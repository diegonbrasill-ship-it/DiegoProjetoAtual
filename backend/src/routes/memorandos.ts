// backend/src/routes/memorandos.ts 

import { Router, Request, Response } from "express";
import pool from "../db";
import { authMiddleware, checkRole } from "../middleware/auth";
import { logAction } from "../services/logger";
import { PARECER_SOCIAL_BE_TYPE } from "../constants/InstrumentalTypes";
import fs from 'fs';
import path from 'path';
import { unitAccessMiddleware } from "../middleware/unitAccess.middleware"; 
// 🛑 CORREÇÃO V.16: Importa cleanSqlString E coerceToIntOrNull corretamente
import { cleanSqlString, coerceToIntOrNull } from '../utils/sqlUtils'; 

const router = Router();

// =======================================================================
// INTERFACES E FUNÇÕES AUXILIARES DE FORMATAÇÃO 
// =======================================================================
interface ParecerBruto {
    id: number;
    valor_concessao: string; // Mantido como string, será parseado no map
    servidor_id: number;
    servidor_nome: string;
    requerente_nome: string; 
    dados_concessao_jsonb: {
        auxilios_solicitados: {
            natalidade?: Record<string, boolean>;
            vulnerabilidade?: Record<string, boolean>;
            calamidade?: Record<string, boolean>;
        };
        [key: string]: any;
    };
}

// --- FUNÇÕES AUXILIARES DE FORMATAÇÃO ---
function formatarNomeBeneficio(tipoPrincipal: string, key: string): string {
    if (key === 'kit_enxoval') return 'Natalidade: Kit Enxoval';
    if (key === 'pecunia_custo_enxoval') return 'Natalidade: Pecúnia (Custo Enxoval)';
    if (key === 'ajuda_de_custo') return 'Vulnerabilidade: Ajuda de Custo';
    if (key === 'aluguel_social') return 'Vulnerabilidade: Aluguel Social';
    if (key === 'beneficios_materiais') return 'Calamidade: Bens Materiais';
    if (key === 'itens_necessidades_basicas') return 'Vulnerabilidade: Itens Básicos';
    if (key === 'documentacao_civil') return 'Vulnerabilidade: Documentação Civil';
    if (key === 'itens_uso_cotidiano') return 'Vulnerabilidade: Itens Cotidianos';

    const principal = tipoPrincipal.charAt(0).toUpperCase() + tipoPrincipal.slice(1);
    const sub = key.split('_').map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
    
    return `${principal}: ${sub}`;
}

function extrairBeneficioEspecifico(jsonbData: any): string {
    const dadosConcessao = typeof jsonbData === 'string' 
        ? JSON.parse(jsonbData) 
        : jsonbData;

    const auxilios = dadosConcessao?.auxilios_solicitados || {};

    for (const tipoPrincipal in auxilios) {
        const subAuxilios = auxilios[tipoPrincipal];
        if (subAuxilios) {
            for (const key in subAuxilios) {
                if (subAuxilios[key] === true) {
                    return formatarNomeBeneficio(tipoPrincipal, key);
                }
            }
        }
    }
    return 'Não especificado';
}


// =======================================================================
// MIDDLEWARE: Aplica autenticação e verifica permissões (MANTIDO)
// =======================================================================
router.use(authMiddleware, checkRole(['tecnico_superior', 'tecnico_medio', 'tecnico_cras', 'gestor', 'coordenador', 'coordenador_cras']));

// =======================================================================
// ROTA GET /memorandos/sugestao-lotes 
// 🚨 CORREÇÃO V.104: JOIN com "casos" para o nome do requerente
// =======================================================================
router.get("/sugestao-lotes", unitAccessMiddleware('cras_instrumentais', 'unit_id'), async (req: Request, res: Response) => {
    
    const accessFilter = req.accessFilter!;
    
    let unitFilter = '';
    // PARECER_SOCIAL_BE_TYPE é $1.
    let params: (string | number | null)[] = [PARECER_SOCIAL_BE_TYPE];
    
    let paramIndex = 2; // O PARECER_SOCIAL_BE_TYPE é $1 na query final
    
    if (accessFilter.whereClause !== 'TRUE') {
        // 🛑 CORREÇÃO V.40: Lógica robusta para Servidores CRAS (Não-Gestores)
        const unitId = coerceToIntOrNull(accessFilter.params[0]);
        
        if (unitId !== null) {
            // Usa binding simples $N
            params.push(unitId);
            // Cláusula AND explícita (ci.unit_id = id_cras OU ci.unit_id IS NULL)
            unitFilter = cleanSqlString(`AND (ci.unit_id = CAST($${paramIndex} AS INTEGER) OR ci.unit_id IS NULL)`);
            paramIndex++;
        } else {
            // Se o ID for nulo, não aplica filtro de unidade, dando acesso total.
            unitFilter = ``;
        }
        
    } else {
        // Gestor Geral (accessFilter.whereClause === 'TRUE')
        // Permissão Total: Filtro vazio.
        unitFilter = ``; 
    }
    
    const query = cleanSqlString(`
        SELECT 
            ci.id, 
            ci.valor_concessao, /* 🚨 V.104: Valor explícito para parseFloat */
            ci.dados_concessao_jsonb, /* 🚨 V.104: JSONB explícito para extração do benefício */
            ci.servidor_id,
            c.nome AS requerente_nome, /* 🚨 V.104: Nome do requerente do JOIN CASOS */
            u.nome_completo AS servidor_nome
        FROM 
            cras_instrumentais ci
        JOIN
            users u ON ci.servidor_id = u.id
        LEFT JOIN
            casos c ON ci.caso_id = c.id /* 🚨 V.104: Necessário para obter o nome robusto do requerente */
        WHERE 
            ci.parecer_status = 'DEFERIDO'      
        AND 
            ci.memo_id IS NULL                 
            ${unitFilter} /* <-- FILTRO CONDICIONAL ACV */
        AND
            ci.tipo_instrumental = $1::instrumental_tipo 
        ORDER BY
            ci.id;
    `);

    try {
        const result = await pool.query(query, params);
        
        const pareceresBrutos = result.rows as ParecerBruto[];
        
        // --- LÓGICA DE AGRUPAMENTO NA MEMÓRIA ---
        const sugestoesMap = new Map<string, any>();
        
        for (const parecer of pareceresBrutos) {
            // 🚨 V.65: Conversão segura do valor na memória (corrige o R$ 0,00)
            const valor = parseFloat(parecer.valor_concessao) || 0;
            
            const dadosConcessao = typeof parecer.dados_concessao_jsonb === 'string' 
                ? JSON.parse(parecer.dados_concessao_jsonb) 
                : parecer.dados_concessao_jsonb;

            const auxilios = dadosConcessao?.auxilios_solicitados || {};
            
            let foundMatch = false;

            for (const tipoPrincipal in auxilios) {
                const subAuxilios = auxilios[tipoPrincipal];
                if (subAuxilios) {
                    for (const key in subAuxilios) {
                        if (subAuxilios[key] === true) {
                            
                            const tipoBeneficioChave = `${tipoPrincipal}-${key}`; 
                            const nomeBeneficio = formatarNomeBeneficio(tipoPrincipal, key);
                            
                            const grupo = sugestoesMap.get(tipoBeneficioChave) || {
                                key: tipoBeneficioChave,
                                tipo_beneficio: nomeBeneficio,
                                total_processos: 0,
                                total_valor: 0,
                            };
                            
                            grupo.total_processos += 1;
                            grupo.total_valor += valor;
                            
                            sugestoesMap.set(tipoBeneficioChave, grupo);
                            foundMatch = true;
                            break; 
                        }
                    }
                }
                if (foundMatch) break;
            }
        }
        
        const sugestoesFinais = Array.from(sugestoesMap.values()).sort((a, b) => a.tipo_beneficio.localeCompare(b.tipo_beneficio));

        res.json(sugestoesFinais);

    } catch (err: any) {
        console.error("Erro ao processar sugestões de lote (Node.js):", err.message);
        res.json([]); 
    }
});

// =======================================================================
// ROTA GET /memorandos/:id/pareceres 
// 🚨 CORREÇÃO V.65: Remove CAST do SQL e usa parseFloat seguro.
// =======================================================================
router.get("/:id/pareceres", unitAccessMiddleware('cras_instrumentais', 'unit_id'), async (req: Request, res: Response) => {
    const memoId = req.params.id;
    const accessFilter = req.accessFilter!;
    
    // 🚨 CORREÇÃO ACV: Filtro condicional de unidade para Gestor
    let unitFilter = '';
    // O memoId é o $1
    let params: (string | number | null)[] = [memoId];
    
    // 🚨 CORREÇÃO ACV: Consome o filtro puro do middleware e aplica o alias 'ci.'
    if (accessFilter.whereClause !== 'TRUE') {
        // 🛑 CORREÇÃO V.40: Lógica robusta para Servidores CRAS
        const unitId = coerceToIntOrNull(accessFilter.params[0]);
        
        if (unitId !== null) {
            params.push(unitId); // $2
            unitFilter = cleanSqlString(`AND (ci.unit_id = CAST($2 AS INTEGER) OR ci.unit_id IS NULL)`);
        } else {
            unitFilter = ``; 
        }
    } else {
        // Gestor Geral
        unitFilter = ``; 
    }
    
    try {
        // 🛑 CORREÇÃO DA QUERY: Remove CAST e usa a coluna original 🛑
        const query = cleanSqlString(`
            SELECT 
                ci.id, 
                ci.data_instrumental AS data_atendimento, 
                ci.assunto, 
                ci.valor_concessao, /* 🚨 V.65: Sem CAST */
                ci.dados_concessao_jsonb, 
                ci.dados_concessao_jsonb->>'requerente_nome' AS requerente_nome, 
                ci.parecer_status,
                u.nome_completo AS servidor_nome
            FROM 
                cras_instrumentais ci
            JOIN 
                users u ON ci.servidor_id = u.id
            WHERE 
                ci.memo_id = CAST($1 AS INTEGER) /* 🛑 TIPAGEM DO MEMO_ID */
                ${unitFilter} 
            ORDER BY 
                ci.data_instrumental ASC
        `); 

        const result = await pool.query(query, params);

        // LÓGICA DE PROCESSAMENTO NO NODE.JS (V.65: Aplica parseFloat)
        const pareceres = result.rows.map(row => {
            const beneficio_solicitado_nome = extrairBeneficioEspecifico(row.dados_concessao_jsonb);
            
            return {
                ...row,
                // Conversão explícita no Node.js
                valor_concessao: parseFloat(row.valor_concessao) || 0,
                beneficio_solicitado_nome: beneficio_solicitado_nome, 
                dados_concessao_jsonb: undefined, 
            }
        });

        res.json(pareceres);

    } catch (err: any) {
        console.error(`🚨 Erro ao buscar pareceres do memorando ${memoId}: ${err.message}`);
        res.status(500).json({ message: "Erro interno ao buscar detalhes do lote." });
    }
});


// =======================================================================
// ROTA GET /memorandos/pareceres-pendentes
// 🚨 CORREÇÃO V.65: Remove CAST do SQL e usa parseFloat seguro.
// =======================================================================
router.get("/pareceres-pendentes", unitAccessMiddleware('cras_instrumentais', 'unit_id'), async (req: Request, res: Response) => {
    
    const accessFilter = req.accessFilter!;

    let unitFilter = '';
    // 🛑 CORREÇÃO V.21: Usa a constante STRING diretamente no array de parâmetros
    let params: (string | number | null)[] = [PARECER_SOCIAL_BE_TYPE]; // $1
    
    // 🚨 CORREÇÃO ACV: Consome o filtro puro do middleware e aplica o alias 'ci.'
    if (accessFilter.whereClause !== 'TRUE') {
        // 🛑 CORREÇÃO V.40: Lógica robusta para Servidores CRAS
        const unitId = coerceToIntOrNull(accessFilter.params[0]);
        
        if (unitId !== null) {
            params.push(unitId); // $2
            unitFilter = cleanSqlString(`AND (ci.unit_id = CAST($2 AS INTEGER) OR ci.unit_id IS NULL)`);
        } else {
            unitFilter = ``; 
        }
    } else {
        // Gestor Geral
        unitFilter = ``; 
    }
    
    const query = cleanSqlString(`
        SELECT 
            ci.id, 
            ci.data_instrumental AS data_atendimento, 
            ci.assunto, 
            ci.valor_concessao, /* 🚨 V.65: Sem CAST */
            ci.dados_concessao_jsonb->>'requerente_nome' AS requerente_nome,
            u.nome_completo AS servidor_nome
        FROM 
            cras_instrumentais ci
        JOIN 
            users u ON ci.servidor_id = u.id
        WHERE 
            ci.parecer_status = 'DEFERIDO'      
        AND 
            ci.memo_id IS NULL                 
            ${unitFilter} /* <-- FILTRO CONDICIONAL */
        AND
            ci.tipo_instrumental = $1::instrumental_tipo /* 🛑 CORREÇÃO V.21 */
        ORDER BY 
            ci.data_instrumental ASC
    `);

    try {
        const result = await pool.query(query, params);
        
        const pareceres = result.rows.map(row => ({
            ...row,
            // Conversão explícita no Node.js (corrige o R$ 0,00)
            valor_concessao: parseFloat(row.valor_concessao) || 0,
        }));

        res.json(pareceres);

    } catch (err: any) {
        console.error("Erro ao buscar pareceres pendentes:", err.message);
        res.status(500).json({ message: "Erro interno ao listar pareceres pendentes para memorando." });
    }
});

// =======================================================================
// ROTA POST /memorandos/gerar-lote (MANTIDO)
// =======================================================================
router.post("/gerar-lote", async (req: Request, res: Response) => {
    
    const { numero_memorando, data_emissao } = req.body;
    const user = req.user!;
    // 🛑 CORREÇÃO: Acessa as propriedades do usuário de forma correta e desestrutura 'id'
    const { id: servidor_emissor_id, unit_id: loggedUnitId, username } = user; 
    
    if (!numero_memorando || !data_emissao || !loggedUnitId) {
        return res.status(400).json({ message: "Dados incompletos para a geração do memorando/lote." });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // 🛑 CORREÇÃO: Variável renomeada e Query atualizada (V.21)
        const selectPendentesQueryForLot = cleanSqlString(`
            SELECT id FROM cras_instrumentais
            WHERE parecer_status = 'DEFERIDO'
            AND memo_id IS NULL
            AND unit_id = $1
            AND tipo_instrumental = $2::instrumental_tipo /* 🛑 CORREÇÃO V.21 */
            FOR UPDATE;
        `);
        // 🛑 CORREÇÃO V.21: Passa a constante como STRING
        const pareceresPendentes = await client.query(selectPendentesQueryForLot, [loggedUnitId, PARECER_SOCIAL_BE_TYPE]);
        
        const parecerIds = pareceresPendentes.rows.map(row => row.id);

        if (parecerIds.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ message: "Não há Pareceres Deferidos pendentes para criar o Memorando." });
        }
        // 🚨 RESTANTE DA LÓGICA (RESTAURADO) 🚨
        
        // 2. Cria o registro do Memorando (Lote)
        const insertMemoQuery = cleanSqlString(`
            INSERT INTO memorandos (
                numero_memorando, data_emissao, servidor_emissor_id, unit_id, status
            )
            VALUES ($1, $2, $3, $4, 'EMITIDO')
            RETURNING id;
        `);
        const memoResult = await client.query(insertMemoQuery, [
            numero_memorando,
            data_emissao,
            servidor_emissor_id, // Usando o id desestruturado
            loggedUnitId
        ]);
        const novoMemoId = memoResult.rows[0].id;

        // 3. Vincula todos os pareceres encontrados ao novo Memorando (Lote)
        const updatePareceresQuery = cleanSqlString(`
            UPDATE cras_instrumentais
            SET memo_id = $1, parecer_status = 'ENVIADO_LOTE'
            WHERE id = ANY($2::int[]);
        `);
        await client.query(updatePareceresQuery, [novoMemoId, parecerIds]);

        await client.query('COMMIT');
        
        await logAction({
            userId: servidor_emissor_id, // Usando o id desestruturado
            username,
            action: 'CREATE_LOTE_MEMORANDO',
            details: { memoId: novoMemoId, numero: numero_memorando, count: parecerIds.length, unitId: loggedUnitId }
        });

        res.status(201).json({
            message: `Memorando nº ${numero_memorando} (ID: ${novoMemoId}) gerado com sucesso. ${parecerIds.length} processos vinculados.`,
            memoId: novoMemoId,
            pareceresVinculados: parecerIds.length
        });

    } catch (err: any) {
        await client.query('ROLLBACK');
        console.error("Erro fatal ao gerar memorando/lote:", err.message);
        res.status(500).json({ message: "Erro interno ao gerar o lote de Benefícios Eventuais." });
    } finally {
        client.release();
    }
});


// =======================================================================
// ROTA GET /memorandos (MANTIDO)
// =======================================================================
router.get("/", unitAccessMiddleware('memorandos', 'unit_id'), async (req: Request, res: Response) => {
    const accessFilter = req.accessFilter!;
    
    // 🚨 CORREÇÃO ACV: Consome o filtro puro do middleware e aplica o alias 'm.'
    let unitFilter = '';
    let params: (string | number | null)[] = [];
    let paramIndex = 1;

    if (accessFilter.whereClause !== 'TRUE') {
        // 🛑 CORREÇÃO V.40: Lógica robusta para Servidores CRAS
        const unitId = coerceToIntOrNull(accessFilter.params[0]);
        
        if (unitId !== null) {
            params.push(unitId); // $1
            unitFilter = cleanSqlString(`WHERE (m.unit_id = CAST($1 AS INTEGER) OR m.unit_id IS NULL)`);
        } else {
            unitFilter = ``; 
        }
    } else {
        // Gestor Geral
        unitFilter = ``; 
    }
    
    // A query é executada com os parâmetros do ACV. 
    const query = cleanSqlString(`
        SELECT 
            m.id, m.numero_memorando, m.data_emissao, m.status, m.data_recebimento_setor,
            u.nome_completo AS servidor_emissor_nome,
            (SELECT COUNT(*) FROM cras_instrumentais ci WHERE ci.memo_id = m.id) AS total_pareceres
        FROM memorandos m JOIN users u ON m.servidor_emissor_id = u.id
        ${unitFilter} /* <-- FILTRO DE UNIDADE */
        ORDER BY m.data_emissao DESC;
    `);

    try {
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err: any) {
        console.error("Erro ao listar memorandos:", err.message);
        res.status(500).json({ message: "Erro interno ao listar memorandos." });
    }
});


// =======================================================================
// ROTA PATCH /memorandos/:id/status (MANTIDO)
// =======================================================================
router.patch("/:id/status", async (req: Request, res: Response) => {
    const memoId = req.params.id;
// ... (Lógica da rota PATCH mantida inalterada)
    const { status } = req.body;
    const user = req.user!;
    const { id: userId, username } = user;
    
    if (!status) {
        return res.status(400).json({ message: "O novo status é obrigatório." });
    }

    const allowedStatuses = ['EMITIDO', 'RECEBIDO_SETOR', 'PROCESSADO', 'PAGO', 'CANCELADO'];
    if (!allowedStatuses.includes(status)) {
        return res.status(400).json({ message: "Status inválido." });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const updateMemoQuery = cleanSqlString(`
            UPDATE memorandos
            SET status = $1, data_recebimento_setor = CASE WHEN $1 = 'RECEBIDO_SETOR' THEN NOW() ELSE data_recebimento_setor END
            WHERE id = CAST($2 AS INTEGER) AND unit_id = CAST($3 AS INTEGER) 
            RETURNING id, numero_memorando;
        `);
        // Memo ID (string), Status (string), User Unit ID (number)
        const result = await pool.query(updateMemoQuery, [status, memoId, user.unit_id]);

        if (result.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ message: "Memorando não encontrado ou você não tem permissão para alterá-lo." });
        }
        
        const numeroMemorando = result.rows[0].numero_memorando;

        if (status === 'PAGO') {
            await client.query(cleanSqlString(`
                UPDATE beneficios_eventuais
                SET status_pagamento = 'CONCEDIDO_PAGO'
                WHERE parecer_id IN (
                    SELECT id FROM cras_instrumentais WHERE memo_id = CAST($1 AS INTEGER) /* 🛑 TIPAGEM DO memo_id AQUI */
                );
            `), [memoId]);
        }
        
        await client.query('COMMIT');
        
        await logAction({
            userId: userId, // 🛑 Usando o userId desestruturado
            username,
            action: 'UPDATE_LOTE_STATUS',
            details: { memoId, numero: numeroMemorando, status }
        });

        res.json({ message: `Status do Memorando nº ${numeroMemorando} atualizado para: ${status}` });

    } catch (err: any) {
        await client.query('ROLLBACK');
        console.error("Erro ao atualizar status do memorando:", err.message);
        res.status(500).json({ message: "Erro interno ao atualizar o status do memorando." });
    } finally {
        client.release();
    }
});


export default router;
