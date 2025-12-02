// backend/src/routes/instrumentais.ts 

import { Router, Request, Response, NextFunction } from "express";
import pool from "../db";
import { authMiddleware, checkRole } from "../middleware/auth";
import { unitAccessMiddleware } from "../middleware/unitAccess.middleware"; 
import { logAction } from "../services/logger";
import { cleanSqlString, coerceToIntOrNull } from '../utils/sqlUtils';
import { PARECER_SOCIAL_BE_TYPE } from '../constants/InstrumentalTypes'; 

const router = Router();

// Middleware de autenticação para todas as rotas
router.use(authMiddleware, checkRole(['tecnico_superior', 'tecnico_medio', 'tecnico_cras', 'gestor', 'coordenador', 'coordenador_cras']));


// =======================================================================
// ROTA GET /instrumentais/ (CONSULTA GERAL)
// =======================================================================
router.get("/", unitAccessMiddleware('cras_instrumentais', 'unit_id'), async (req: Request, res: Response) => {

    const { tipo, status } = req.query as { tipo?: string, status?: string }; 
    const accessFilter = req.accessFilter!;
    
    const instrumentalType = tipo || PARECER_SOCIAL_BE_TYPE; 

    try {
        let whereClauses: string[] = [];
        const params: (string | number | null)[] = [instrumentalType];
        
        whereClauses.push(cleanSqlString(`ci.tipo_instrumental = CAST($1 AS instrumental_tipo)`));
        
        if (status) {
            params.push(status.toUpperCase()); 
            whereClauses.push(`ci.parecer_status = $2`); 
        } 
        
        const acvParamOffset = params.length; 
        let accessWhere = accessFilter.whereClause;
        
        if (accessFilter.whereClause !== 'TRUE') {
           for (let i = 0; i < accessFilter.params.length; i++) {
               const oldPlaceholder = new RegExp(`\\$${i + 1}`, 'g');
               const newParamIndex = acvParamOffset + i + 1;
               const newPlaceholder = `CAST($${newParamIndex} AS INTEGER)`; 
               
               accessWhere = accessWhere.replace(/unit_id/g, `ci.unit_id`); 
               accessWhere = accessWhere.replace(oldPlaceholder, newPlaceholder);
               
               params.push(coerceToIntOrNull(accessFilter.params[i]));
            }
            
            accessWhere = `(${accessWhere} OR ci.unit_id IS NULL)`;
        } else {
            accessWhere = `TRUE OR ci.unit_id IS NULL`;
        }
        
        whereClauses.push(accessWhere);

        const finalQuery = cleanSqlString(`
            SELECT 
                ci.id, 
                ci.tipo_instrumental, 
                ci.data_instrumental, 
                ci.parecer_status,
                CAST(ci.valor_concessao AS TEXT) AS valor_concessao, 
                ci.dados_concessao_jsonb, 
                c.nome AS caso_nome, 
                u.nome_completo AS servidor_nome,
                ci.unit_id,
                /* 🚨 CORREÇÃO V.104: Força o Assunto a usar o nome do caso se o Assunto for genérico/vazio */
                CASE 
                    WHEN ci.assunto IS NULL OR ci.assunto LIKE 'Requerimento BE: %undefined%' OR ci.assunto = ''
                    THEN CONCAT('Requerimento BE: ', c.nome)
                    ELSE ci.assunto
                END AS assunto

            FROM cras_instrumentais ci
            LEFT JOIN casos c ON ci.caso_id = c.id
            LEFT JOIN users u ON ci.servidor_id = u.id
            WHERE ${whereClauses.join(' AND ')}
            ORDER BY ci.data_instrumental DESC
        `);

        const result = await pool.query(finalQuery, params);
        
        res.json(result.rows);
    } catch (error: any) {
        console.error("Erro ao buscar lista geral de pareceres (API /instrumentais/):", error.message);
        res.status(500).json({ message: "Erro interno ao buscar pareceres." });
    }
});


// =======================================================================
// ROTA GET /instrumentais/pareceres-pendentes - LISTAR INSTRUMENTAIS PENDENTES
// =======================================================================
router.get("/pareceres-pendentes", unitAccessMiddleware('cras_instrumentais', 'unit_id'), async (req: Request, res: Response) => {

    const { tipo } = req.query as { tipo?: string };
    const accessFilter = req.accessFilter!;
    
    const instrumentalType = tipo || PARECER_SOCIAL_BE_TYPE; 

    try {
        let whereClauses: string[] = [];
        const params: (string | number | null)[] = [instrumentalType];
        
        whereClauses.push(cleanSqlString(`ci.tipo_instrumental = CAST($1 AS instrumental_tipo)`));
        whereClauses.push(`ci.parecer_status = 'PENDENTE'`); 
        
        // 2. Filtro ACV (Lógica de Permissão de Acesso)
        let accessWhere = accessFilter.whereClause;
        const acvParamOffset = params.length; 

        if (accessFilter.whereClause !== 'TRUE') {
           for (let i = 0; i < accessFilter.params.length; i++) {
               const oldPlaceholder = new RegExp(`\\$${i + 1}`, 'g');
               const newParamIndex = acvParamOffset + i + 1;
               const newPlaceholder = `CAST($${newParamIndex} AS INTEGER)`; 
               
               accessWhere = accessWhere.replace(/unit_id/g, `ci.unit_id`); 
               accessWhere = accessWhere.replace(oldPlaceholder, newPlaceholder);
               
               params.push(coerceToIntOrNull(accessFilter.params[i]));
           }
           
           accessWhere = `(${accessWhere} OR ci.unit_id IS NULL)`;
        } else {
            accessWhere = `TRUE OR ci.unit_id IS NULL`;
        }
        
        whereClauses.push(accessWhere);

        const finalQuery = cleanSqlString(`
            SELECT 
                ci.id, 
                ci.tipo_instrumental, 
                ci.data_instrumental, 
                ci.parecer_status,
                CAST(ci.valor_concessao AS TEXT) AS valor_concessao, 
                ci.dados_concessao_jsonb, 
                c.nome AS caso_nome, 
                u.nome_completo AS servidor_nome,
                ci.unit_id,
                CASE 
                    WHEN ci.assunto IS NULL OR ci.assunto LIKE 'Requerimento BE: %undefined%' OR ci.assunto = ''
                    THEN CONCAT('Requerimento BE: ', c.nome)
                    ELSE ci.assunto
                END AS assunto
            FROM cras_instrumentais ci
            LEFT JOIN casos c ON ci.caso_id = c.id
            LEFT JOIN users u ON ci.servidor_id = u.id
            WHERE ${whereClauses.join(' AND ')}
            ORDER BY ci.data_instrumental DESC
        `);

        const result = await pool.query(finalQuery, params);
        
        if (result.rowCount === 0) {
            return res.status(200).json([]);
        }

        res.json(result.rows);
    } catch (error: any) {
        console.error("Erro ao buscar pareceres pendentes (API /instrumentais/pareceres-pendentes):", error.message);
        res.status(500).json({ message: "Erro interno ao buscar pareceres pendentes." });
    }
});


// =======================================================================
// ROTA GET /instrumentais/pareceres-deferidos - LISTA PARA LOTEAMENTO
// =======================================================================
router.get("/pareceres-deferidos", unitAccessMiddleware('cras_instrumentais', 'unit_id'), async (req: Request, res: Response) => {
    const { tipo } = req.query as { tipo?: string };
    const accessFilter = req.accessFilter!; 
    
    const instrumentalType = tipo || PARECER_SOCIAL_BE_TYPE; 

    try {
        let whereClauses: string[] = [];
        const params: (string | number | null)[] = [instrumentalType]; 
        
        // 1. Filtro de Tipo
        whereClauses.push(cleanSqlString(`ci.tipo_instrumental = CAST($1 AS instrumental_tipo)`));

        // 2. Filtro de Status: APROVADO e não loteado
        whereClauses.push(`ci.parecer_status = 'APROVADO'`);
        whereClauses.push(`ci.memo_id IS NULL`);

        const finalQuery = cleanSqlString(`
            SELECT 
                ci.id, 
                ci.tipo_instrumental, 
                ci.data_instrumental, 
                ci.parecer_status,
                CAST(ci.valor_concessao AS TEXT) AS valor_concessao, 
                ci.dados_concessao_jsonb, 
                c.nome AS caso_nome, 
                u.nome_completo AS servidor_nome,
                ci.unit_id,
                /* 🚨 CORREÇÃO V.104: Força o Assunto a usar o nome do caso se o Assunto for genérico/vazio */
                CASE 
                    WHEN ci.assunto IS NULL OR ci.assunto LIKE 'Requerimento BE: %undefined%' OR ci.assunto = ''
                    THEN CONCAT('Requerimento BE: ', c.nome)
                    ELSE ci.assunto
                END AS assunto
            FROM cras_instrumentais ci
            LEFT JOIN casos c ON ci.caso_id = c.id
            LEFT JOIN users u ON ci.servidor_id = u.id
            WHERE ${whereClauses.join(' AND ')}
            ORDER BY ci.data_instrumental DESC
        `);

        const result = await pool.query(finalQuery, params);
        
        // DELEGAÇÃO DO FILTRO ACV PARA O NODE.JS (FILTRAGEM PÓS-CONSULTA)
        const userUnitId = coerceToIntOrNull(req.user!.unit_id) || null;
        const isGestorGeral = accessFilter.whereClause === 'TRUE';
        
        if (isGestorGeral) {
            return res.json(result.rows); 
        }

        const filteredRows = result.rows.filter(row => {
            const docUnitId = coerceToIntOrNull(row.unit_id) || null;
            const isGlobal = docUnitId === null;
            const isUserUnit = docUnitId === userUnitId;
            
            return isUserUnit || isGlobal;
        });
        
        if (filteredRows.length === 0) {
            return res.status(200).json([]);
        }

        res.json(filteredRows);
    } catch (error: any) {
        console.error("Erro ao buscar pareceres deferidos para loteamento (API /instrumentais/pareceres-deferidos):", error.message);
        res.status(500).json({ message: "Erro interno ao buscar pareceres deferidos." });
    }
});

// =======================================================================
// ROTA GET /instrumentais/:id - DETALHE DO INSTRUMENTAL
// =======================================================================
router.get("/:id", unitAccessMiddleware('cras_instrumentais', 'unit_id'), async (req: Request, res: Response) => {
    const { id } = req.params;
    const accessFilter = req.accessFilter!;
    
    try {
        let whereClause = `ci.id = CAST($1 AS INTEGER)`; 
        const finalParams: (string | number | object | null)[] = [id]; 
        
        const selectFields = `
            ci.id, ci.caso_id, ci.servidor_id, ci.data_instrumental, ci.tipo_instrumental, 
            ci.assunto, ci.conteudo, ci.parecer_status, ci.memo_id, ci.unit_id,
            CAST(ci.valor_concessao AS TEXT) AS valor_concessao, 
            ci.dados_concessao_jsonb 
        `;

        const query = cleanSqlString(`
            SELECT ${selectFields}, u.nome_completo AS servidor_nome
            FROM cras_instrumentais ci 
            LEFT JOIN casos c ON ci.caso_id = c.id
            LEFT JOIN users u ON ci.servidor_id = u.id
            WHERE ${whereClause}
        `);
        
        const result = await pool.query(query, finalParams); 

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Documento não encontrado." });
        }

        // REVALIDAÇÃO DE ACESSO PÓS-CONSULTA
        const instrumental = result.rows[0];
        const userUnitId = coerceToIntOrNull(req.user!.unit_id) || null;
        
        const isGestorGeral = accessFilter.whereClause === 'TRUE';
        const docUnitId = coerceToIntOrNull(instrumental.unit_id) || null;
        const isGlobal = docUnitId === null;
        const isUserUnit = docUnitId === userUnitId;

        if (!isGestorGeral && !isGlobal && !isUserUnit) {
            console.warn(`[ACV BLOCK] Servidor ${req.user!.id} (${userUnitId}) tentou acessar doc ${id} na unidade ${docUnitId}`);
            return res.status(403).json({ message: "Acesso negado. O documento pertence a outra unidade." });
        }
        
        
        // Tratamento para JSON string 
        if (instrumental.dados_concessao_jsonb && typeof instrumental.dados_concessao_jsonb === 'string') {
            try {
                instrumental.dados_concessao_jsonb = JSON.parse(instrumental.dados_concessao_jsonb);
            } catch (e) {
                instrumental.dados_concessao_jsonb = {}; 
            }
        }
        
        res.json(instrumental);

    } catch (error: any) { 
        console.error("❌ ERRO CRÍTICO NA ROTA DETALHE /:id:", { 
            message: error.message, 
            stack: error.stack, 
            code: error.code || 'N/A'
        });
        res.status(500).json({ message: "Erro interno ao buscar o documento. Falha de acesso ACV." });
    }
});

// =======================================================================
// ROTA POST /instrumentais/analise-elegibilidade - SERVIÇO DE ANÁLISE IA (MOCK)
// =======================================================================
router.post("/analise-elegibilidade", async (req: Request, res: Response) => {
    const { rendaTotal, membrosFamilia } = req.body;
    
    let status_elegibilidade: 'ELEGIVEL' | 'ALERTA' | 'INADEQUADO';
    let pontuacao_risco: number;
    let justificativa_algoritmo: string;

    const rendaPerCapita = (Number(rendaTotal) || 0) / (Number(membrosFamilia) || 1);
    
    if (rendaPerCapita <= 250) {
        status_elegibilidade = 'ELEGIVEL';
        pontuacao_risco = 90;
        justificativa_algoritmo = "A renda per capita está abaixo do limite de R$ 250, indicando alta vulnerabilidade socioeconômica.";
    } else if (rendaPerCapita > 250 && rendaPerCapita <= 500) {
        status_elegibilidade = 'ALERTA';
        pontuacao_risco = 50;
        justificativa_algoritmo = "A renda per capita está na faixa de Alerta. Recomenda-se análise detalhada do histórico de benefícios e composição familiar.";
    } else {
        status_elegibilidade = 'INADEQUADO';
        pontuacao_risco = 10;
        justificativa_algoritmo = "A renda per capita excede o limite estabelecido. O caso é inadequado para o benefício social, salvo exceções previstas na legislação.";
    }

    return res.json({
        pontuacao_risco,
        status_elegibilidade,
        justificativa_algoritmo
    });
});


// =======================================================================
// ROTA POST / - CRIAÇÃO DE NOVO INSTRUMENTAL
// =======================================================================

router.post("/", async (req: Request, res: Response) => {
    const { 
        caso_id: raw_caso_id, 
        servidor_id: raw_servidor_id, 
        instrumental_tipo, 
        parecer_status = 'PENDENTE',
        conteudo, 
        dados_concessao_jsonb = null 
    } = req.body;
    
    const userId = req.user!.id; 
    const username = req.user!.username;
    const isGestorGeral = req.user!.roles.includes('gestor'); 
    
    const caso_id = coerceToIntOrNull(raw_caso_id);
    const servidor_id = coerceToIntOrNull(raw_servidor_id);
    
    const unitIdToUse = isGestorGeral
        ? null 
        : req.user!.unit_id || null;
    
    try {
        if (caso_id === null || servidor_id === null) {
            return res.status(400).json({ message: "Invalid input: ID do Caso ou Servidor deve ser um número válido." });
        }

        const instrumental_tipo_final = 'Parecer Social BE'; 
        
        const query = cleanSqlString(`
            INSERT INTO cras_instrumentais (
                caso_id, servidor_id, data_instrumental, tipo_instrumental, 
                parecer_status, assunto, conteudo, unit_id, dados_concessao_jsonb 
            ) VALUES (
                CAST($1 AS INTEGER), CAST($2 AS INTEGER), CURRENT_DATE, CAST($3 AS instrumental_tipo), 
                $4, $5, $6, CAST($7 AS INTEGER), $8 
            )
            RETURNING *
        `);

        const result = await pool.query(query, [
            caso_id, 
            servidor_id, 
            instrumental_tipo_final,    
            parecer_status,        
            `Requerimento BE: ${req.body.requerente_nome || 'Caso Desconhecido'}`, 
            conteudo,               
            unitIdToUse,          
            dados_concessao_jsonb ? JSON.stringify(dados_concessao_jsonb) : null, 
        ]);

        await logAction({ userId, username, action: 'CREATE_INSTRUMENTAL', details: { instrumentalId: result.rows[0].id, tipo: instrumental_tipo_final } });

        res.status(201).json(result.rows[0]);
    } catch (error: any) {
        console.error("Erro ao criar instrumental:", error.message);
        res.status(500).json({ message: "Erro ao criar instrumental." });
    }
});

// =======================================================================
// 🆕 ROTA PATCH /:id - ATUALIZAÇÃO DE INSTRUMENTAL
// =======================================================================
router.patch("/:id", async (req: Request, res: Response) => {
    const { id } = req.params;
    const { 
        caso_id: raw_caso_id, 
        servidor_id: raw_servidor_id, 
        instrumental_tipo, 
        parecer_status,
        conteudo,
        unit_id, 
        dados_concessao_jsonb 
    } = req.body;
    
    const userId = req.user!.id; 
    const username = req.user!.username;

    const caso_id = coerceToIntOrNull(raw_caso_id);
    const servidor_id = coerceToIntOrNull(raw_servidor_id);

    try {
        if (caso_id === null || servidor_id === null) {
            return res.status(400).json({ message: "Invalid input: ID do Caso ou Servidor deve ser um número válido." });
        }
        
        const instrumental_tipo_final = 'Parecer Social BE'; 

        const query = cleanSqlString(`
            UPDATE cras_instrumentais SET
                caso_id = CAST($1 AS INTEGER),
                servidor_id = CAST($2 AS INTEGER),
                tipo_instrumental = CAST($3 AS instrumental_tipo),
                parecer_status = $4,
                conteudo = $5,
                unit_id = CAST($6 AS INTEGER),
                dados_concessao_jsonb = $7
            WHERE id = CAST($8 AS INTEGER) AND parecer_status = 'PENDENTE'
            RETURNING *
        `);

        const result = await pool.query(query, [
            caso_id, 
            servidor_id, 
            instrumental_tipo_final,
            parecer_status, 
            conteudo,
            unit_id,
            dados_concessao_jsonb ? JSON.stringify(dados_concessao_jsonb) : null,
            id
        ]);

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Instrumental não encontrado ou status não permite edição (apenas PENDENTE)." });
        }

        await logAction({ userId, username, action: 'UPDATE_INSTRUMENTAL', details: { instrumentalId: id, tipo: instrumental_tipo_final } });

        res.json(result.rows[0]);
    } catch (error: any) {
        console.error(`Erro ao atualizar instrumental ${id}:`, error.message);
        res.status(500).json({ message: "Erro ao atualizar instrumental." });
    }
});

// =======================================================================
// ROTA PATCH /:id/aprovar - MUDANÇA DE STATUS PARA APROVADO
// =======================================================================
router.patch("/:id/aprovar", async (req: Request, res: Response) => {
    const { id } = req.params;
    const { parecer_jsonb } = req.body;
    const { id: userId, username } = req.user!;

    try {
        const query = cleanSqlString(`
            UPDATE cras_instrumentais
            SET parecer_status = 'APROVADO', parecer_jsonb = $1
            WHERE id = CAST($2 AS INTEGER)
            RETURNING id, tipo_instrumental 
        `);
        const result = await pool.query(query, [JSON.stringify(parecer_jsonb), id]);

        if (result.rowCount === 0) return res.status(404).json({ message: "Instrumental não encontrado." });
        
        await logAction({ userId, username, action: 'APPROVE_INSTRUMENTAL', details: { instrumentalId: id, tipo: result.rows[0].tipo_instrumental } });

        res.json({ message: "Instrumental aprovado com sucesso." });
    } catch (error: any) {
        console.error(`Erro ao aprovar instrumental ${id}:`, error.message);
        res.status(500).json({ message: "Erro interno ao aprovar instrumental." });
    }
});

// =======================================================================
// ROTA PATCH /:id/reprovar - MUDANÇA DE STATUS PARA REPROVADO
// =======================================================================
router.patch("/:id/reprovar", async (req: Request, res: Response) => {
    const { id } = req.params;
    const { parecer_jsonb } = req.body;
    const { id: userId, username } = req.user!;

    try {
        const query = cleanSqlString(`
            UPDATE cras_instrumentais
            SET parecer_status = 'REPROVADO', parecer_jsonb = $1
            WHERE id = CAST($2 AS INTEGER)
            RETURNING id, tipo_instrumental 
        `);
        const result = await pool.query(query, [JSON.stringify(parecer_jsonb), id]);

        if (result.rowCount === 0) return res.status(404).json({ message: "Instrumental não encontrado." });

        await logAction({ userId, username, action: 'REPROVE_INSTRUMENTAL', details: { instrumentalId: id, tipo: result.rows[0].tipo_instrumental } });

        res.json({ message: "Instrumental reprovado com sucesso." });
    } catch (error: any) {
        console.error(`Erro ao reprovar instrumental ${id}:`, error.message);
        res.status(500).json({ message: "Erro interno ao reprovar instrumental." });
    }
});

// =======================================================================
// 🆕 ROTA DELETE /:id - EXCLUSÃO DE INSTRUMENTAL
// =======================================================================
router.delete("/:id", async (req: Request, res: Response) => {
    const { id } = req.params;
    const { id: userId, username } = req.user!;

    try {
        const query = cleanSqlString(`
            DELETE FROM cras_instrumentais
            WHERE id = CAST($1 AS INTEGER) AND parecer_status = 'PENDENTE'
            RETURNING id, tipo_instrumental
        `);
        const result = await pool.query(query, [id]);

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Instrumental não encontrado ou status não permite exclusão (apenas PENDENTE pode ser excluído)." });
        }
        
        await logAction({ userId, username, action: 'DELETE_INSTRUMENTAL', details: { instrumentalId: id, tipo: result.rows[0].tipo_instrumental } });

        res.json({ message: "Instrumental excluído com sucesso." });
    } catch (error: any) {
        console.error(`Erro ao excluir instrumental ${id}:`, error.message);
        res.status(500).json({ message: "Erro interno ao excluir instrumental." });
    }
});

// =======================================================================
// ROTA GET /:id/download - DOWNLOAD DO DOCUMENTO
// =======================================================================
router.get("/:id/download", async (req: Request, res: Response) => {
    const { id } = req.params;
    // Lógica para download (exemplo)
    try {
        const query = cleanSqlString(`
            SELECT conteudo, tipo_instrumental 
            FROM cras_instrumentais 
            WHERE id = CAST($1 AS INTEGER)
        `);
        const result = await pool.query(query, [id]);

        if (result.rowCount === 0) return res.status(404).json({ message: "Documento não encontrado." });

        const doc = result.rows[0];
        const filename = `${doc.tipo_instrumental}_ID${id}.json`;

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
        res.send(doc.conteudo);
    } catch (error) {
        console.error(`Erro ao fazer download do instrumental ${id}:`, error);
        res.status(500).json({ message: "Erro ao gerar arquivo para download." });
    }
});

// =======================================================================
// ROTA GET /instrumentais/:id/historico - BUSCA DA TIMELINE
// =======================================================================
router.get("/:id/historico", authMiddleware, async (req: Request, res: Response) => {
    const { id } = req.params;
    
    try {
        const query = cleanSqlString(`
            SELECT 
                data_acao, acao, detalhes, servidor_id,
                u.nome_completo AS responsavel_nome
            FROM processo_historico ph
            JOIN users u ON ph.servidor_id = u.id
            WHERE ph.instrumental_id = CAST($1 AS INTEGER)
            ORDER BY data_acao DESC;
        `);
        
        const result = await pool.query(query, [id]);
        
        res.json(result.rows);
    } catch (err: any) {
        console.error(`Erro ao buscar histórico do instrumental ${id}:`, err.message);
        res.status(500).json({ message: "Erro interno ao buscar histórico." });
    }
});

// =======================================================================
// ROTA GET /instrumentais/historico-caso/:casoId - BUSCA PARECERES ANTERIORES
// =======================================================================
router.get("/historico-caso/:casoId", authMiddleware, async (req: Request, res: Response) => {
    const { casoId } = req.params;
    
    try {
        const query = cleanSqlString(`
            SELECT 
                ci.id, ci.data_instrumental, ci.tipo_instrumental, ci.parecer_status, ci.servidor_id,
                u.nome_completo AS servidor_nome
            FROM cras_instrumentais ci
            JOIN users u ON ci.servidor_id = u.id
            WHERE ci.caso_id = CAST($1 AS INTEGER)
            ORDER BY data_instrumental DESC;
        `);
        
        const result = await pool.query(query, [casoId]);
        
        res.json(result.rows);
    } catch (err: any) {
        console.error(`Erro ao buscar histórico de caso ${casoId}:`, err.message);
        res.status(500).json({ message: "Erro interno ao buscar histórico de caso." });
    }
});


export default router;