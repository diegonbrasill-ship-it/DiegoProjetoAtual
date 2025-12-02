// backend/src/routes/cras.ts 

import express, { Router, Request, Response } from "express";
import pool from "../db";
import { authMiddleware } from "../middleware/auth";
import { unitAccessMiddleware } from "../middleware/unitAccess.middleware"; 
import { logAction } from "../services/logger"; 

// Definimos a interface AuthUser localmente
interface AuthUser {
    id: number;
    username: string;
    role: string;
    unit_id: number | null; 
}

const router = express.Router();

// Função de Limpeza SQL
const cleanSqlString = (sql: string): string => sql.replace(/\s+/g, ' ').trim();

// Aplicamos o authMiddleware (Obrigatório)
router.use(authMiddleware);

// =======================================================================
// 📌 ROTA PRINCIPAL: GET /cras/casos (Listagem e Busca de Prontuário)
// =======================================================================
router.get("/casos", async (req: Request, res: Response) => {
    const user = (req as any).user as AuthUser; 
    const { unitId: queryUnitId } = req.query as { unitId?: string };

    // 🚨 CORREÇÃO V.61: Adicionar encadeamento opcional (?)
    const isGestorGeral = user.role?.toLowerCase() === 'gestor';
    const userUnitId = user.unit_id;

    let finalWhereClause = 'WHERE status = $1';
    let finalParams: (string | number)[] = ['Ativo']; 
    let paramIndex = 2; 

    // 1. LÓGICA DE FILTRO DO GESTOR / TÉCNICO
    if (!isGestorGeral) {
        if (userUnitId !== null) {
            finalWhereClause += ` AND casos.unit_id = $${paramIndex++}`;
            finalParams.push(userUnitId);
        } else {
            finalWhereClause += ' AND 1 = 0'; 
        }
    }
    else {
        if (queryUnitId) {
            finalWhereClause += ` AND casos.unit_id = $${paramIndex++}`;
            finalParams.push(queryUnitId);
        }
    }

    const baseFields = `id, "dataCad", "tecRef", nome, status, unit_id, dados_completos->>'bairro' AS bairro`;
    
    const query = cleanSqlString(`
        SELECT ${baseFields} 
        FROM casos
        ${finalWhereClause}
        ORDER BY "dataCad" DESC
    `);
    
    try {
        const result = await pool.query(query, finalParams); 
        res.json(result.rows); 

    } catch (err: any) {
        console.error("Erro ao listar casos do CRAS:", err.message);
        res.status(500).json({ message: "Erro ao buscar casos do CRAS." });
    }
});

// =======================================================================
// 📌 ROTA 2: GET /cras/casos/:id (Detalhe de um Prontuário)
// =======================================================================
router.get("/casos/:id", async (req: Request, res: Response) => {
    const user = (req as any).user as AuthUser;
    const { id } = req.params;
    // 🚨 CORREÇÃO V.61: Adicionar encadeamento opcional (?)
    const isGestorGeral = user.role?.toLowerCase() === 'gestor';

    try {
        const query = cleanSqlString(`
            SELECT * FROM casos WHERE id = $1 
            ${!isGestorGeral && user.unit_id ? `AND casos.unit_id = $2` : ''}
        `);
        
        const params: (string | number)[] = [id];
        if (!isGestorGeral && user.unit_id) {
            params.push(user.unit_id);
        }

        const result = await pool.query(query, params);

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Caso não encontrado ou acesso negado." });
        }

        res.json(result.rows[0]);
    } catch (err: any) {
        console.error(`Erro ao buscar caso ${id}:`, err.message);
        res.status(500).json({ message: "Erro interno ao buscar o caso." });
    }
});

// =======================================================================
// 📌 ROTA 3: POST /cras/casos (Criação de um Novo Prontuário)
// =======================================================================
router.post("/casos", async (req: Request, res: Response) => {
    const user = (req as any).user as AuthUser;
    const { dataCad, tecRef, nome, dados_completos } = req.body;

    // 1. Validação mínima (Exemplo, idealmente usar Zod)
    if (!dataCad || !tecRef || !nome) {
        return res.status(400).json({ message: "Dados mínimos obrigatórios ausentes: dataCad, tecRef e nome." });
    }

    // 2. Garante que o caso seja vinculado à unidade do usuário
    const unitIdToUse = user.unit_id; 
    
    if (unitIdToUse === null) {
        return res.status(403).json({ message: "Usuário sem unidade de lotação definida. Criação negada." });
    }

    const query = cleanSqlString(`
        INSERT INTO casos ("dataCad", "tecRef", nome, dados_completos, "userId", unit_id)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id;
    `);

    try {
        const result = await pool.query(query, [
            dataCad, 
            tecRef, 
            nome, 
            dados_completos, 
            user.id, 
            unitIdToUse
        ]);

        const novoCasoId = result.rows[0].id;

        // Log de auditoria (Não bloqueante)
        logAction({ userId: user.id, action: 'CREATE_CASO', details: { casoId: novoCasoId, nome: nome } });

        res.status(201).json({ 
            message: "Caso criado com sucesso.",
            id: novoCasoId 
        });

    } catch (err: any) {
        console.error("Erro ao criar caso do CRAS:", err.message);
        res.status(500).json({ message: "Erro ao criar caso." });
    }
});

// =======================================================================
// 🚀 NOVA ROTA 4: PUT /cras/casos/:id (Atualização Completa do Prontuário)
// =======================================================================
router.put("/casos/:id", async (req: Request, res: Response) => {
    const user = (req as any).user as AuthUser;
    const { id } = req.params;
    // 🚨 CORREÇÃO V.61: Adicionar encadeamento opcional (?)
    const isGestorGeral = user.role?.toLowerCase() === 'gestor';

    // ... (restante da rota)
    const { dataCad, tecRef, nome, dados_completos, status } = req.body;

    // 1. Validação mínima
    if (!dataCad || !tecRef || !nome || !status) {
        return res.status(400).json({ message: "Dados mínimos obrigatórios para atualização ausentes." });
    }

    try {
        let updateQuery = cleanSqlString(`
            UPDATE casos 
            SET "dataCad" = $1, "tecRef" = $2, nome = $3, dados_completos = $4, status = $5
            WHERE id = $6
        `);
        
        const params: (string | number | object)[] = [dataCad, tecRef, nome, dados_completos, status, id];
        let paramIndex = 7;

        // 2. ACV: Restringe a atualização APENAS aos casos da unidade do usuário, a menos que seja Gestor.
        if (!isGestorGeral && user.unit_id) {
            updateQuery += ` AND unit_id = $${paramIndex++}`;
            params.push(user.unit_id);
        } else if (!isGestorGeral && user.unit_id === null) {
            return res.status(403).json({ message: "Acesso negado. Usuário não tem unidade lotada para editar casos." });
        }

        updateQuery += ` RETURNING id;`;
        
        const result = await pool.query(updateQuery, params);

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Caso não encontrado ou permissão negada (ACV)." });
        }

        // Log de auditoria (Não bloqueante)
        logAction({ userId: user.id, action: 'UPDATE_CASO', details: { casoId: id, nome: nome, novoStatus: status } });

        res.json({ message: `Caso ${id} atualizado com sucesso.`, id: id });

    } catch (err: any) {
        console.error(`Erro ao atualizar caso ${id}:`, err.message);
        res.status(500).json({ message: "Erro interno ao atualizar caso." });
    }
});

// =======================================================================
// 🚀 NOVA ROTA 5: DELETE /cras/casos/:id (Exclusão Lógica)
// =======================================================================
router.delete("/casos/:id", async (req: Request, res: Response) => {
    const user = (req as any).user as AuthUser;
    const { id } = req.params;
    // 🚨 CORREÇÃO V.61: Adicionar encadeamento opcional (?)
    const isGestorGeral = user.role?.toLowerCase() === 'gestor';

    try {
        let deleteQuery = cleanSqlString(`
            UPDATE casos
            SET status = $1 
            WHERE id = $2
        `);

        const params: (string | number)[] = ['Inativo', id];
        let paramIndex = 3;

        // 1. ACV: Restringe a exclusão APENAS aos casos da unidade do usuário, a menos que seja Gestor.
        if (!isGestorGeral && user.unit_id) {
            deleteQuery += ` AND unit_id = $${paramIndex++}`;
            params.push(user.unit_id);
        } else if (!isGestorGeral && user.unit_id === null) {
            return res.status(403).json({ message: "Acesso negado. Usuário não tem unidade lotada para arquivar casos." });
        }

        deleteQuery += ` RETURNING id;`;
        
        const result = await pool.query(deleteQuery, params);

        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Caso não encontrado ou permissão negada (ACV)." });
        }

        // Log de auditoria (Não bloqueante)
        logAction({ userId: user.id, action: 'DELETE_LOGIC_CASO', details: { casoId: id, status: 'Inativo' } });

        res.json({ message: `Caso ${id} arquivado com sucesso (Status: Inativo).`, id: id });

    } catch (err: any) {
        console.error(`Erro ao arquivar caso ${id}:`, err.message);
        res.status(500).json({ message: "Erro interno ao arquivar caso." });
    }
});


export default router;