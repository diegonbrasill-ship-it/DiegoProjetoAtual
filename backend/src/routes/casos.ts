// backend/src/routes/casos.ts 
import { Router, Request, Response } from "express";
import pool from "../db";
import { authMiddleware } from "../middleware/auth";
import { unitAccessMiddleware } from "../middleware/unitAccess.middleware";
import { logAction } from "../services/logger";
import { UNIT_ID_CREAS, UNIT_ID_VIGILANCIA } from "../utils/constants";
import { checkCaseAccess } from "../middleware/caseAccess.middleware"; 
import { cleanSqlString, toNullIfEmpty, coerceToIntOrNull } from '../utils/sqlUtils';


const router = Router();

// ⭐️ CONSTANTES DO BACKEND ⭐️
const CREAS_UNIT_ID = 1;
const CRAS_UNIT_IDS = [2, 3, 4, 5]; 
const VIGILANCIA_ROLE = 'vigilancia';

// =======================================================================
// FUNÇÃO DE ANONIMIZAÇÃO DE DADOS (MANTIDA)
// =======================================================================
export function anonimizarDadosSeNecessario(
    user: { id: number; role: string; unit_id: number | null },
    data: any
): any {
    // ... (Lógica de anonimização inalterada)
    const isVigilancia = user.role === 'vigilancia';
    if (!isVigilancia || !data) return data;

    const anonimizarCaso = (caso: any) => {
        const deveAnonimizar = caso.unit_id === UNIT_ID_CREAS;
        if (!deveAnonimizar) return caso;

        const casoAnonimizado = { ...caso };
        const casoId = casoAnonimizado.id || 'XXX';
        casoAnonimizado.nome = `[DADO SIGILOSO - ID: ${casoId}]`;
        delete casoAnonimizado.cpf;
        delete casoAnonimizado.nis;

        if (casoAnonimizado.dados_completos) {
            casoAnonimizado.dados_completos.nome = `[DADO SIGILOSO - ID: ${casoId}]`;
            delete casoAnonimizado.dados_completos.cpf;
            delete casoAnonimizado.dados_completos.nis;
        }

        return casoAnonimizado;
    };

    return Array.isArray(data) ? data.map(anonimizarCaso) : anonimizarCaso(data);
}

// =======================================================================
// MIDDLEWARES GERAIS DE SEGURANÇA (MANTIDO)
// =======================================================================
router.use(authMiddleware); 

// =======================================================================
// ROTA GET /casos/busca-rapida - BUSCA RÁPIDA PARA ASSOCIAÇÃO DE DEMANDAS
// (MANTIDA)
// =======================================================================
router.get("/busca-rapida", unitAccessMiddleware('casos', 'unit_id'), async (req: Request, res: Response) => {
    const accessFilter = req.accessFilter!;
    const { q } = req.query as { q?: string };
    const searchTerm = q?.trim();

    if (!searchTerm || searchTerm.length < 3) {
        return res.json([]); 
    }

    try {
        // 1. PARÂMETROS DE BUSCA: Estes serão os primeiros ($1, $2, $3, ...)
        const searchParams: any[] = [];
        const addSearchParam = (val: any) => {
            searchParams.push(val);
            return `$${searchParams.length}`;
        };

        const wild = `%${searchTerm}%`;
        const p1 = addSearchParam(wild);
        const p2 = addSearchParam(wild);
        const p3 = addSearchParam(wild);
        
        const idSearch = parseInt(searchTerm, 10);
        let idClause = '';
        
        if (!isNaN(idSearch)) {
            const pId = addSearchParam(idSearch); 
            idClause = ` OR id = ${pId}`; 
        }
        
        const searchClause = cleanSqlString(`
            (nome ILIKE ${p1} OR
             dados_completos->>'nis' ILIKE ${p2} OR
             dados_completos->>'cpf' ILIKE ${p3}
             ${idClause}
            )
        `);
        
        // 2. CONCATENAÇÃO: Junta parâmetros de busca e parâmetros de ACV
        const startParamIndex = searchParams.length; 
        
        let accessWhere = accessFilter.whereClause;
        
        // Apenas remapeia se o filtro não for TRUE (Gestor Geral)
        if (accessWhere !== 'TRUE') {
            // 🚨 ACV: Aplica ALIAS e remapeia placeholders para índices corretos
            for (let i = 0; i < accessFilter.params.length; i++) {
                const oldPlaceholder = new RegExp(`\\$${i + 1}`, 'g');
                
                // 🛑 CORREÇÃO V.11 APLICADA AQUI (MANTIDA)
                const newPlaceholderIndex = `$${startParamIndex + i + 1}`;
                const newPlaceholderWithCast = `CAST(${newPlaceholderIndex} AS INTEGER)`; 
                
                // Aplica coerção e novo índice
                accessWhere = accessFilter.whereClause.replace(/unit_id/g, `unit_id`); 
                accessWhere = accessWhere.replace(oldPlaceholder, newPlaceholderWithCast);
            }
            
            // 🚨 RESILIÊNCIA: Filtro final com tratamento de nulo
            accessWhere = `(${accessWhere} OR unit_id IS NULL)`; 
        }

        // 3. Montagem final
        const allParams = [...searchParams];
        
        // 🚨 CORREÇÃO ESTRUTURAL: Garante que os parâmetros ACV sejam coercidos para number/null
        accessFilter.params.forEach(param => {
            allParams.push(coerceToIntOrNull(param));
        });

        // Se Gestor, aplica filtro 'TRUE' com resiliência
        const finalAccessWhere = accessFilter.whereClause === 'TRUE' ? 'TRUE OR unit_id IS NULL' : accessWhere;

        const query = cleanSqlString(`
            SELECT id, nome, "tecRef", dados_completos->>'nis' AS nis, dados_completos->>'cpf' AS cpf,
                   dados_completos->>'rua' AS endereco, 
                   dados_completos->>'bairro' AS bairro, 
                   dados_completos->>'contato' AS telefone,
                   dados_completos->>'pontoReferencia' AS ponto_referencia,
                   dados_completos->>'dataNascimento' AS dn 
            FROM casos
            WHERE status = 'Ativo' 
              AND (${searchClause})
              AND ${finalAccessWhere} 
            ORDER BY nome ASC
            LIMIT 10
        `);

        const result = await pool.query(query, allParams);
        
        res.json(result.rows);

    } catch (err: any) {
        console.error("❌ ERRO CRÍTICO NA BUSCA RÁPIDA (ACV/SQL):", { 
            message: err.message, 
            stack: err.stack, 
            code: err.code || 'N/A' 
        });
        res.status(500).json({ message: "Erro na busca rápida de casos." });
    }
});

// =======================================================================
// ROTA GET /casos - LISTAR CASOS (ACV)
// (MANTIDA)
// =======================================================================
router.get("/", unitAccessMiddleware('casos', 'unit_id'), async (req: Request, res: Response) => {
    const user = req.user!;
    const accessFilter = req.accessFilter!; 
    
    // 🛑 RESTAURAÇÃO DE ESCOPO 🛑
    let params: any[] = accessFilter.params; 
    const whereClauses: string[] = [];
    whereClauses.push(accessFilter.whereClause);


    const addParam = (val: any) => {
        params.push(val);
        return `$${params.length}`;
    };
    // 🛑 FIM DA RESTAURAÇÃO DE ESCOPO 🛑

    const isVigilancia = user.role.toLowerCase() === 'vigilancia'; 
    const isGestorGeral = user.role.toLowerCase() === 'gestor'; 

    try {
        let query = `
        SELECT id, "dataCad", "tecRef", nome, status,
                 dados_completos->>'bairro' AS bairro,
                 dados_completos->>'confirmacaoViolencia' AS "confirmacaoViolencia",
                 dados_completos->>'membroSocioeducacao' AS "membroSocioeducacao",
                 unit_id
        FROM casos
        `;
        
        // 🚨 ACV: Aplica o filtro de unidade com resiliência a nulos
        let finalAccessWhere;
        if (accessFilter.whereClause !== 'TRUE') {
            // Remove aspas duplas desnecessárias para o PostgreSQL aceitar a cláusula
            finalAccessWhere = accessFilter.whereClause.replace(/"unit_id"/g, `unit_id`);
            finalAccessWhere = `(${finalAccessWhere} OR unit_id IS NULL)`;
        } else {
            finalAccessWhere = `TRUE OR unit_id IS NULL`;
        }
        
        whereClauses[0] = finalAccessWhere; // Sobrescreve o filtro ACV na primeira posição

        // 1. FILTROS DE PESQUISA GERAL (q, tecRef)
        const searchTarget = req.query.q || req.query.tecRef;
        if (searchTarget) {
            const wild = `%${searchTarget}%`;
            const p1 = addParam(wild);
            const p2 = addParam(wild);
            const p3 = addParam(wild);
            const p4 = addParam(wild);

            whereClauses.push(cleanSqlString(`
            (nome ILIKE ${p1} OR
              "tecRef" ILIKE ${p2} OR
              dados_completos->>'nis' ILIKE ${p3} OR
              dados_completos->>'cpf' ILIKE ${p4})
            `));
        } 
        // 2. FILTROS DE DRILL-DOWN (Filtro/Valor) - CORREÇÃO CRÍTICA
        else if (req.query.filtro && req.query.valor) {
            const jsonKey = req.query.filtro;
            const phValor = addParam(req.query.valor);

            if (jsonKey === 'recebeBPC') {
                whereClauses.push(`(dados_completos->>'${jsonKey}' = 'Idoso' OR dados_completos->>'${jsonKey}' = 'PCD')`);
                params.pop(); 
            } else if (jsonKey === 'por_bairro' || jsonKey === 'por_violencia' || jsonKey === 'por_canal') {
                const targetKey = jsonKey.replace('por_', '');
                whereClauses.push(`LOWER(dados_completos->>'${targetKey}') = LOWER(${phValor}::TEXT)`);
            } else {
                whereClauses.push(`dados_completos->>'${jsonKey}' = ${phValor}::TEXT`);
            }
        }

        // 3. FILTROS BÁSICOS (status, confirmedViolence, socioeducacao)
        const status = req.query.status || 'Ativo';
        if (status && status !== 'todos') {
            const ph = addParam(status);
            whereClauses.push(`status = ${ph}::VARCHAR`);
        }
        if (req.query.confirmedViolence === 'true') whereClauses.push(`(dados_completos->>'confirmacaoViolencia')::TEXT = 'Confirmada'`);
        if (req.query.socioeducacao === 'true') whereClauses.push(`(dados_completos->>'membroSocioeducacao')::TEXT = 'Sim'`);

        // Montagem final da query
        if (whereClauses.length > 0) query += ` WHERE ${whereClauses.join(' AND ')}`;
        query += ` ORDER BY "dataCad" DESC`;

        // Execução
        const result = await pool.query(cleanSqlString(query), params);
        const dadosProcessados = anonimizarDadosSeNecessario(user, result.rows);
        res.json(dadosProcessados);

    } catch (err: any) {
        console.error("❌ ERRO CRÍTICO NA LISTAGEM (ACV/SQL):", { 
            message: err.message, 
            stack: err.stack, 
            code: err.code || 'N/A' 
        });
        res.status(500).json({ message: "Erro ao buscar casos." });
    }
});

// =======================================================================
// ROTA POST /casos (MANTIDA)
// =======================================================================
router.post("/", async (req: Request, res: Response) => {
    
    const { 
        nome, 
        dataCad, 
        tecRef, 
        status, 
        unit_id,
    } = req.body;

    // 🛑 Mapeamento EXPLICITO e Conversão de "" para NULL
    const dados_completos_cleaned: any = {};
    const jsonbKeys = [
        'nis', 'idade', 'sexo', 'corEtnia', 'primeiraInfSuas', 
        'bairro', 'rua', 'pontoReferencia', 'contato', 
        'recebePropPai', 'recebePAA', 'recebeBPC', 'recebeHabitacaoSocial',
        'escolaridade', 'rendaFamiliar'
    ];

    jsonbKeys.forEach(key => {
        const rawValue = req.body[key];
        dados_completos_cleaned[key] = toNullIfEmpty((rawValue === "" || rawValue === undefined) ? null : rawValue);
    });
    
    const dadosCompletosJSON = JSON.stringify(dados_completos_cleaned);

    const nomeToUse = nome || null;
    const tecRefToUse = tecRef || null;
    const unitIdToUse = unit_id || req.user!.unit_id || null;
    const statusToUse = status || 'Ativo';
    const dataCadToUse = dataCad || new Date().toISOString().split('T')[0];

    const userId = req.user!.id;
    const username = req.user!.username;

    try {
        const insertQuery = cleanSqlString(`
            INSERT INTO casos (nome, "dataCad", "tecRef", status, unit_id, "userId", dados_completos)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
        `);

        const result = await pool.query(insertQuery, [
            nomeToUse, 
            dataCadToUse, 
            tecRefToUse, 
            statusToUse, 
            unitIdToUse, 
            userId, 
            dadosCompletosJSON
        ]);

        // ... (Restante da lógica POST)
        const casoBase = result.rows[0];
        
        // Mescla os dados JSONB para que o Frontend veja todos os campos no objeto raiz
        const casoMesclado = {
            ...casoBase.dados_completos,
            id: casoBase.id,
            dataCad: casoBase.dataCad,
            tecRef: casoBase.tecRef,
            nome: casoBase.nome,
            status: casoBase.status,
            unit_id: casoBase.unit_id,
        };


        await logAction({ userId, username, action: 'CREATE_CASE', details: { casoId: casoBase.id } });
        
        // Retorna o objeto mesclado!
        res.status(201).json(casoMesclado);
    } catch (err: any) {
        console.error("Erro ao criar caso:", err.message);
        res.status(500).json({ message: "Erro ao criar caso." });
    }
});

// =======================================================================
// ROTA PUT /casos/:id (MANTIDA)
// =======================================================================
router.put("/:id", checkCaseAccess('params', 'id'), async (req: Request, res: Response) => {
    const { id } = req.params;
    const novosDados = req.body;
    const { id: userId, username } = req.user!;

    try {
        const resultAtual = await pool.query(cleanSqlString('SELECT dados_completos, "dataCad", "tecRef", nome FROM casos WHERE id = $1'), [id]);
        if (resultAtual.rowCount === 0) return res.status(404).json({ message: "Caso não encontrado." });

        const dadosExistentes = resultAtual.rows[0];
        
        const dadosMesclados = { 
            ...dadosExistentes.dados_completos, 
            ...novosDados 
        };

        // ⭐️ Lógica de Mesclagem de campos raiz (Corrigida e Consolidada)
        const dataCad = novosDados.dataCad || dadosExistentes.dataCad; 
        const tecRef = novosDados.tecRef || dadosExistentes.tecRef;
        const nome = novosDados.nome || dadosExistentes.nome || null;
        
        await pool.query(
            cleanSqlString(`UPDATE casos SET "dataCad" = $1, "tecRef" = $2, nome = $3, dados_completos = $4 WHERE id = $5`),
            [dataCad, tecRef, nome, JSON.stringify(dadosMesclados), id]
        );

        await logAction({ userId, username, action: 'UPDATE_CASE', details: { casoId: id } });
        res.status(200).json({ message: "Prontuário atualizado com sucesso!", caso: dadosMesclados });
    } catch (err: any) {
        console.error(`Erro ao atualizar caso ${id}:`, err.message);
        res.status(500).json({ message: "Erro interno ao atualizar o prontuário." });
    }
});

// =======================================================================
// ROTA PATCH /casos/:id/status (MANTIDA)
// =======================================================================
router.patch("/:id/status", checkCaseAccess('params', 'id'), async (req: Request, res: Response) => {
    const { id } = req.params;
    const { status } = req.body;
    const { id: userId, username } = req.user!;
    
    if (!status || !['Ativo', 'Desligado', 'Arquivado'].includes(status)) {
        return res.status(400).json({ message: "Status inválido. Valores permitidos: Ativo, Desligado, Arquivado." });
    }
    
    try {
        const result = await pool.query(cleanSqlString('UPDATE casos SET status = $1 WHERE id = $2 RETURNING nome'), [status, id]);
        if (result.rowCount === 0) return res.status(404).json({ message: 'Caso não encontrado.' });

        await logAction({ userId, username, action: 'UPDATE_CASE_STATUS', details: { casoId: id, nomeVitima: result.rows[0].nome, novoStatus: status } });
        res.status(200).json({ message: `Caso ${id} atualizado para '${status}' com sucesso.` });
    } catch (err: any) {
        console.error(`Erro ao atualizar status do caso ${id}:`, err.message);
        res.status(500).json({ message: "Erro interno ao atualizar o status do caso." });
    }
});

// =======================================================================
// DELETE /casos/:id (MANTIDA)
// =======================================================================
router.delete("/:id", checkCaseAccess('params', 'id'), async (req: Request, res: Response) => {
    const { id } = req.params;
    const { id: userId, username } = req.user!;
    try {
        const result = await pool.query(cleanSqlString('DELETE FROM casos WHERE id = $1 RETURNING nome'), [id]);

        if (result.rowCount === 0) return res.status(404).json({ message: 'Caso não encontrado.' });

        await logAction({ userId, username, action: 'DELETE_CASE', details: { casoId: id, nomeVitima: result.rows[0].nome } });
        res.status(200).json({ message: 'Caso excluído com sucesso.' });
    } catch (err: any) {
        console.error("Erro ao excluir caso:", err.message);
        res.status(500).json({ message: "Erro ao excluir caso." });
    }
});

// =======================================================================
// GET /casos/:id - DETALHES DO CASO (ACV - CORREÇÃO V.12: INJEÇÃO DE LISTA)
// 🛑 CORREÇÃO CRÍTICA: Elimina o uso de $2, $3, etc., para o filtro de unidade.
// =======================================================================
router.get("/:id", unitAccessMiddleware('casos', 'unit_id'), async (req: Request, res: Response) => {
    const { id } = req.params;
    const user = req.user!;
    const accessFilter = req.accessFilter!; 

    // 1. Parâmetro $1 (ID do caso) e Lista de Parâmetros de Unidade (SQL Literal)
    const unitParams: (string | number | null)[] = [coerceToIntOrNull(id)]; // Apenas o $1
    let unitWhere: string;

    if (accessFilter.whereClause === 'TRUE') {
        unitWhere = 'TRUE';
    } else {
        // 🚨 NOVA ESTRATÉGIA: Cria uma lista de IDs de unidade para o operador IN
        const unitIds = accessFilter.params
            .map(id => coerceToIntOrNull(id))
            .filter(id => id !== null) // Remove nulos
            .join(', '); // Converte em string '1, 2, 3'
        
        if (unitIds.length > 0) {
            // Filtra por unit_id IN (1, 2, 3) e adiciona resiliência
            unitWhere = `(c.unit_id IN (${unitIds}) OR c.unit_id IS NULL)`;
        } else {
            // Se a lista de unidades é vazia (usuário sem permissão), restringe acesso
            unitWhere = 'FALSE'; 
        }
    }
    
    // 2. Montando a Query Segura (Apenas $1 é um parâmetro bindado)
    // c.id = CAST($1 AS INTEGER) é o único bind com tipagem garantida.
    const checkQuery = cleanSqlString(`SELECT * FROM casos c WHERE c.id = CAST($1 AS INTEGER) AND ${unitWhere}`);

    try {
        // EXECUTA: Somente o ID do caso no array de parâmetros
        const casoResult = await pool.query(checkQuery, unitParams);
        
        if (casoResult.rowCount === 0) {
            return res.status(404).json({ message: "Caso não encontrado ou acesso restrito." });
        }

        const casoBase = casoResult.rows[0];

        // ... (Busca demandas e montagem da resposta)
        const demandasQuery = cleanSqlString(`
            SELECT id, tipo_documento, instituicao_origem, data_recebimento, status
            FROM demandas
            WHERE caso_associado_id = $1
            ORDER BY data_recebimento DESC
        `);
        const demandasResult = await pool.query(demandasQuery, [id]);

        const casoCompleto = {
            ...casoBase.dados_completos,
            id: casoBase.id,
            dataCad: casoBase.dataCad,
            tecRef: casoBase.tecRef,
            nome: casoBase.nome,
            userId: casoBase.userId,
            status: casoBase.status,
            unit_id: casoBase.unit_id,
            demandasVinculadas: demandasResult.rows
        };

        const dadosProcessados = anonimizarDadosSeNecessario(user, casoCompleto);
        res.json(dadosProcessados);
    } catch (err: any) {
        console.error(`Erro ao buscar detalhes do caso ${id}:`, err.message);
        res.status(500).json({ message: "Erro ao buscar detalhes do caso." });
    }
});

// =======================================================================
// GET /casos/:casoId/encaminhamentos (ACV - CORREÇÃO V.12: INJEÇÃO DE LISTA)
// 🛑 CORREÇÃO CRÍTICA: Elimina o uso de $2, $3, etc., para o filtro de unidade.
// =======================================================================
router.get("/:casoId/encaminhamentos", unitAccessMiddleware('casos', 'unit_id'), async (req: Request, res: Response) => {
    const { casoId } = req.params;
    const accessFilter = req.accessFilter!; // Cláusula de filtro de unidade

    // 1. Parâmetro $1 (ID do caso) e Lista de Parâmetros de Unidade (SQL Literal)
    const unitParams: (string | number | null)[] = [coerceToIntOrNull(casoId)]; // Apenas o $1
    let unitWhere: string;

    if (accessFilter.whereClause === 'TRUE') {
        unitWhere = 'TRUE';
    } else {
        // 🚨 NOVA ESTRATÉGIA: Cria uma lista de IDs de unidade para o operador IN
        const unitIds = accessFilter.params
            .map(id => coerceToIntOrNull(id))
            .filter(id => id !== null) // Remove nulos
            .join(', '); // Converte em string '1, 2, 3'
        
        if (unitIds.length > 0) {
            // Filtra por c.unit_id IN (1, 2, 3) e adiciona resiliência
            unitWhere = `(c.unit_id IN (${unitIds}) OR c.unit_id IS NULL)`;
        } else {
            // Se a lista de unidades é vazia (usuário sem permissão), restringe acesso
            unitWhere = 'FALSE'; 
        }
    }

    // 2. Query: Busca encaminhamentos APENAS se o caso pertencer à unidade
    // enc."casoId" = CAST($1 AS INTEGER) é o único bind com tipagem garantida.
    const checkQuery = cleanSqlString(`
        SELECT enc.id, enc."servicoDestino", enc."dataEncaminhamento", enc.status,
               enc.observacoes, usr.username AS "tecRef"
        FROM encaminhamentos enc
        LEFT JOIN users usr ON enc."userId" = usr.id
        LEFT JOIN casos c ON enc."casoId" = c.id
        WHERE enc."casoId" = CAST($1 AS INTEGER) AND ${unitWhere}
        ORDER BY enc."dataEncaminhamento" DESC
    `);


    try {
        // EXECUTA: Somente o ID do caso no array de parâmetros
        const result = await pool.query(checkQuery, unitParams);
        res.json(result.rows);
    } catch (err: any) {
        console.error(`Erro ao listar encaminhamentos para o caso ${casoId}:`, err.message);
        res.status(500).json({ message: "Erro ao buscar encaminhamentos." });
    }
});


export default router;

