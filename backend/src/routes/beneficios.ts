// backend/src/routes/beneficios.ts 

import { Router, Request, Response } from "express";
import pool from "../db";
import { authMiddleware, checkRole } from "../middleware/auth";
import { logAction } from "../services/logger";
// 🚨 CORREÇÃO ESTRUTURAL: Importar ACV e utilitários agnósticos
import { unitAccessMiddleware } from "../middleware/unitAccess.middleware"; 
import { cleanSqlString } from '../utils/sqlUtils';


const router = Router();


// Permissão: Apenas técnicos e gestores podem registrar a concessão formal
router.use(authMiddleware, checkRole(['tecnico_superior', 'tecnico_medio', 'tecnico_cras', 'gestor', 'coordenador', 'coordenador_cras']));


// =======================================================================
// ROTA GET /beneficios - LISTAR CONCESSÕES PENDENTES (LOTE DE PAGAMENTO)
// 🛑 CORREÇÃO V.38: Usa asserção de não-nulo (!) para resolver erro de tipagem.
// =======================================================================
router.get("/", unitAccessMiddleware('beneficios_eventuais', 'unit_id'), async (req: Request, res: Response) => {
    
    const accessFilter = req.accessFilter!; // 🛑 CORREÇÃO: Asserção de não-nulo
    
    try {
        // 1. Cláusula de Status: Apenas PENDENTE_PAGAMENTO
        let whereClause = `be.status_pagamento = 'PENDENTE_PAGAMENTO'`;
        
        let accessWhere = accessFilter.whereClause;
        
        // 🚨 CORREÇÃO FINAL ACV: Aplica o ALIAS e a resiliência
        if (accessFilter.whereClause !== 'TRUE') {
             // O filtro puro do middleware (unit_id = $1) é convertido para be.unit_id = $1 (ou $2, etc.)
             accessWhere = accessFilter.whereClause.replace(/unit_id/g, `be.unit_id`);
             
             // Mapeamento dos placeholders
             const paramsLength = 0; // Não há parâmetros antes
             let mappedWhere = accessWhere;
             const unitParams: (string | number)[] = [];

             for (let i = 0; i < accessFilter.params.length; i++) {
                const oldPlaceholder = new RegExp(`\\$${i + 1}`, 'g');
                const newPlaceholder = `$${paramsLength + i + 1}::INTEGER`;
                mappedWhere = mappedWhere.replace(oldPlaceholder, newPlaceholder);
                unitParams.push(accessFilter.params[i]);
             }
             
             // Adiciona a resiliência a nulos (vê registros de Gestores/Coordenadores)
             accessWhere = `(${mappedWhere} OR be.unit_id IS NULL)`;
             
             // Define os parâmetros finais
             req.accessFilter!.params = unitParams; // 🛑 CORREÇÃO: Assegurando o acesso

        } else {
             // Gestor Geral (accessFilter.whereClause === 'TRUE')
             accessWhere = `TRUE OR be.unit_id IS NULL`;
        }
        
        whereClause += ` AND ${accessWhere}`;
        
        // Parâmetros: Apenas os parâmetros de unidade gerados pelo middleware.
        const params: (string | number)[] = req.accessFilter!.params; // 🛑 CORREÇÃO: Assegurando o acesso
        
        const query = cleanSqlString(`
            SELECT 
                be.id, be.requerente_nome, be.valor_concessao, be.mes_referencia,
                be.status_pagamento, ci.caso_id,
                u.nome_completo AS servidor_nome
            FROM beneficios_eventuais be
            LEFT JOIN cras_instrumentais ci ON be.parecer_id = ci.id
            LEFT JOIN users u ON ci.servidor_id = u.id
            WHERE ${whereClause}
            ORDER BY be.data_solicitacao DESC
        `);

        const result = await pool.query(query, params);
        
        res.json(result.rows);

    } catch (error: any) {
        console.error("❌ ERRO CRÍTICO NA LISTAGEM DE BENEFÍCIOS (ACV/SQL):", error);
        res.status(500).json({ message: "Erro interno ao listar benefícios." });
    }
});

// =======================================================================
// ROTA POST /beneficios - REGISTRAR CONCESSÃO FORMAL DE BE
// 🚨 CORREÇÃO V.103: Adicionar a coluna unit_id no INSERT e no params.
// =======================================================================
router.post("/", async (req: Request, res: Response) => {
    // Dados esperados do Front-end:
    const { 
        parecer_id, 
        data_solicitacao, 
        tipo_auxilio, 
        requerente_nome, 
        familia_cadastrada, // Boolean ou String ('Sim'/'Não')
        valor_concessao: valorConcessaoInput, // 🛑 RENOMEADO para evitar conflito com o valor do Parecer
        dados_bancarios,
        mes_referencia
    } = req.body;
    
    const user = req.user!; 
    const { id: servidor_id, username } = user;
    
    // 🛑 CORREÇÃO V.103: Obtém unit_id do usuário (Gestor = null, Servidor CRAS = ID da unidade)
    const unitIdToUse = user.unit_id || null; 
    
    // 1. Validação Básica
    if (!parecer_id || !tipo_auxilio || !data_solicitacao) {
        return res.status(400).json({ message: "O ID do Parecer, Tipo de Auxílio e Data de Solicitação são obrigatórios." });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN'); // Início da transação

        // 2. VERIFICAÇÃO CRÍTICA: O Parecer existe e está DEFERIDO?
        const checkParecerQuery = cleanSqlString(`
            SELECT valor_concessao, dados_concessao_jsonb 
            FROM cras_instrumentais 
            WHERE id = $1 AND parecer_status = 'DEFERIDO'
        `);
        const parecerResult = await client.query(checkParecerQuery, [parecer_id]);

        if (parecerResult.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(409).json({ message: "Concessão negada: O Parecer técnico não foi encontrado ou não está DEFERIDO." });
        }
        
        // 3. OBTENÇÃO DE DADOS DO PARECER (Fonte da Verdade)
        const parecerData = parecerResult.rows[0];
        
        // 🛑 CORREÇÃO DE CONSISTÊNCIA: Usa o valor aprovado no Parecer.
        const valorAprovado = parecerData.valor_concessao || 0.00;
        
        // 🛑 MELHORIA DE SEGURANÇA: Usa os dados bancários do payload, mas cai nos dados do parecer.
        const dadosBancariosFinal = dados_bancarios || parecerData.dados_concessao_jsonb;

        // 4. CRIAÇÃO DO REGISTRO DE CONCESSÃO
        const insertConcessaoQuery = cleanSqlString(`
            INSERT INTO beneficios_eventuais (
                parecer_id, data_solicitacao, tipo_auxilio, requerente_nome, familia_cadastrada,
                valor_concessao, dados_bancarios, mes_referencia, status_pagamento, unit_id
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'PENDENTE_PAGAMENTO', CAST($9 AS INTEGER))
            RETURNING *
        `);
        
        const params: (string | number | null | boolean)[] = [
            parecer_id,
            data_solicitacao,
            tipo_auxilio,
            requerente_nome || null,
            familia_cadastrada === 'Sim', // Converte para BOOLEAN para o DB
            valorAprovado, // 🛑 Usa o valor do Parecer
            JSON.stringify(dadosBancariosFinal),
            mes_referencia || null,
             unitIdToUse // 🛑 V.103: Adiciona o unit_id como $9
        ];
        
        const result = await client.query(insertConcessaoQuery, params);
        const novaConcessao = result.rows[0];

        // 5. ATUALIZAÇÃO DO PARECER: Marcar o Parecer como 'CONCEDIDO'
        await client.query(cleanSqlString(`
            UPDATE cras_instrumentais SET parecer_status = 'CONCEDIDO' WHERE id = $1
        `), [parecer_id]);


        await client.query('COMMIT'); // Finaliza a transação
        
        await logAction({ userId: servidor_id, username, action: 'CREATE_BE_CONCESSION', details: { concessaoId: novaConcessao.id, tipo: tipo_auxilio } });
        
        res.status(201).json(novaConcessao);

    } catch (err: any) {
        await client.query('ROLLBACK'); // Desfaz tudo em caso de erro
        console.error("Erro fatal ao registrar concessão:", err.message);
        res.status(500).json({ message: "Erro interno ao registrar o Benefício Eventual." });
    } finally {
        client.release();
    }
});


export default router;