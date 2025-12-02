// backend/src/routes/users.ts

import { Router, Request, Response, NextFunction } from "express";
import pool from "../db";
import bcrypt from "bcryptjs";
import { QueryResult } from "pg";
import { authMiddleware, checkRole } from "../middleware/auth";
import { logAction } from "../services/logger";
import { unitAccessMiddleware } from "../middleware/unitAccess.middleware"; 

const router = Router();

// 📌 SOLUÇÃO DE LIMPEZA EXTREMA
const cleanSqlString = (sql: string): string => {
    return sql.replace(/\s+/g, ' ').trim();
};

// 🛑 CORREÇÃO ARQUITETURAL: Aplicamos APENAS a autenticação de forma global
router.use(authMiddleware);


// =======================================================================
// MIDDLEWARE AUXILIAR: Checa se o usuário pode editar o alvo (Baseado no unit_id)
// 🛑 MIDDLEWARE APLICADO AQUI (Não está no router.use, pois precisa do req.params)
// =======================================================================
async function checkUserUnitAccess(req: Request, res: Response, next: NextFunction) {
    const { id } = req.params;
    // 🛑 NOVO: Aplicamos o filtro de unidade apenas para a checagem local
    unitAccessMiddleware('users', 'unit_id')(req, res, async () => {
        const accessFilter = req.accessFilter!; // O filtro está garantido aqui

        // 1. Resolve Placeholders e Parâmetros (O ID do alvo é o primeiro parâmetro)
        const params: (string | number)[] = [id];
        
        // 2. Concatena a checagem de ID com a cláusula de acesso, remapeando placeholders
        let unitWhere = accessFilter.whereClause;

        // Se a cláusula não for TRUE (Gestor Geral), injetamos os parâmetros de ACV após o $1 (ID do Alvo)
        if (unitWhere !== 'TRUE') {
             const filterParams = accessFilter.params;
             let currentParamIndex = 1; // O ID do Alvo é o $1

             for (let i = 0; i < filterParams.length; i++) {
                 // Substitui $1, $2 (do filtro) por $2, $3 (na query)
                 const oldPlaceholder = new RegExp(`\\$${i + 1}`, 'g');
                 const newPlaceholder = `$${currentParamIndex + 1 + i}`;
                 unitWhere = unitWhere.replace(oldPlaceholder, newPlaceholder);
             }
             
             // 3. Adiciona os parâmetros do filtro (unit_id)
             params.push(...filterParams);
             unitWhere = `AND ${unitWhere}`; // Adiciona o AND para concatenar com o ID
        } else {
            // Se for gestor, o filtro é TRUE, apenas ID é necessário.
            unitWhere = '';
        }

        // 4. Checa se o ID do usuário (req.params.id) está dentro da(s) unidade(s) permitida(s).
        const query = cleanSqlString(`SELECT id FROM users WHERE id = $1 ${unitWhere}`);
        
        try {
            const result = await pool.query(query, params);
            if (result.rowCount === 0) {
                return res.status(403).json({ message: "Acesso Proibido. Você não pode editar usuários de outras unidades." });
            }
            next();
        } catch (error) {
            console.error("Erro na checagem de acesso de usuário (SQL):", error);
            res.status(500).json({ message: "Erro de validação de acesso." });
        }
    });
}


// =======================================================================
// ROTA GET /users (Listagem: AGORA LISTA TODOS ATIVOS DA UNIDADE)
// 🛑 MIDDLEWARE APLICADO AQUI 🛑
// =======================================================================
router.get("/", 
    unitAccessMiddleware('users', 'unit_id'), // Aplica o ACV de forma granular
    async (req: Request, res: Response) => {
    const accessFilter = req.accessFilter!; 
    
    try {
        let query = 'SELECT id, username, role, nome_completo, cargo, is_active, unit_id FROM users'; 
        const params: (string | number)[] = [];
        const additionalWhereClauses: string[] = [];

        // 1. Resolve Placeholders e Parâmetros do Filtro de Unidade
        if (accessFilter.whereClause !== 'TRUE') { 
            
            // A rota GET /users só tem o filtro de unidade. Ele usa $1, $2, etc. diretamente.
            additionalWhereClauses.push(accessFilter.whereClause);
            params.push(...accessFilter.params);

        } 
        
        // ⭐️ FIX: Lista APENAS usuários ativos.
        additionalWhereClauses.push('is_active = true');

        // Juntar as cláusulas e montar a query
        if (additionalWhereClauses.length > 0) {
             query += ` WHERE ${additionalWhereClauses.join(' AND ')} ORDER BY nome_completo ASC`;
        } else {
             query += ` ORDER BY nome_completo ASC`;
        }

        const finalQuery = cleanSqlString(query); 
        const result = await pool.query(finalQuery, params);
        
        res.json(result.rows);
    } catch (err: any) {
        console.error("Erro ao listar usuários:", err.message);
        res.status(500).json({ message: "Erro ao buscar usuários." });
    }
    }
);


// =======================================================================
// ROTA POST /users (Criação)
// =======================================================================
router.post("/", checkRole(['coordenador', 'gestor']), async (req: Request, res: Response) => {
// ... (Rota inalterada)
    const { username, password, role, nome_completo, cargo, unit_id } = req.body;
    const adminUser = req.user!; 
    const adminRole = adminUser.role;
    
    // Regra de Autorização de Criação: Coordenadores só podem criar para sua própria unidade. Gestores Máximos podem criar para todos.
    if (adminRole === 'coordenador' && unit_id !== adminUser.unit_id) {
        return res.status(400).json({ message: "Acesso Proibido. Coordenadores só podem criar usuários para sua própria unidade." });
    }
    
    if (!username || !password || !role || !nome_completo || !cargo || unit_id === null) {
        return res.status(400).json({ message: "Todos os campos (usuário, senha, perfil, nome completo, cargo, unidade) são obrigatórios." });
    }
    
    // ⭐️ CORREÇÃO CRÍTICA AQUI: Adicionamos as novas roles do CRAS
    const validRoles = ['tecnico_superior', 'tecnico_medio', 'coordenador', 'gestor', 'vigilancia', 'coordenador_cras', 'tecnico_cras'];
    if (!validRoles.includes(role)) {
        return res.status(400).json({ message: `Perfil (role) inválido. Role recebida: ${role}. Roles aceitas: ${validRoles.join(', ')}` });
    }

    try {
        const userExistsQuery = cleanSqlString('SELECT id FROM users WHERE username = $1');
        const userExists = await pool.query(userExistsQuery, [username]) as QueryResult;
        
        if ((userExists.rowCount ?? 0) > 0) {
            return res.status(400).json({ message: "Este nome de usuário já está em uso." });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const query = cleanSqlString(`
            INSERT INTO users (username, passwordHash, role, nome_completo, cargo, is_active, unit_id) 
            VALUES ($1, $2, $3, $4, $5, true, $6) 
            RETURNING id, username, role, nome_completo, cargo, is_active, unit_id;
        `);
        const result = await pool.query(query, [username, passwordHash, role, nome_completo, cargo, unit_id]);
        const newUser = result.rows[0];
        
        await logAction({
            userId: adminUser.id,
            username: adminUser.username,
            action: 'CREATE_USER',
            details: { createdUserId: newUser.id, createdUsername: newUser.username, createdUnitId: unit_id }
        });

        res.status(201).json(newUser);

    } catch (err: any) {
        console.error("Erro ao criar usuário:", err.message);
        res.status(500).json({ message: "Erro no servidor ao criar usuário." });
    }
});


// =======================================================================
// ROTA PUT /users/:id (Edição)
// 🛑 MIDDLEWARE APLICADO AQUI 🛑
// =======================================================================
router.put("/:id", checkRole(['coordenador', 'gestor']), checkUserUnitAccess, async (req: Request, res: Response) => {
    const { id } = req.params;
    const { username, role, nome_completo, cargo } = req.body;
    const adminUser = req.user!;

    if (!username || !role || !nome_completo || !cargo) {
        return res.status(400).json({ message: "Todos os campos são obrigatórios para edição." });
    }

    try {
        const query = cleanSqlString(`
            UPDATE users 
            SET username = $1, role = $2, nome_completo = $3, cargo = $4 
            WHERE id = $5
            RETURNING id, username, role, nome_completo, cargo, is_active, unit_id;
        `);
        const result = await pool.query(query, [username, role, nome_completo, cargo, id]);

        if (result.rowCount === 0) {
            return res.status(404).json({ message: 'Usuário não encontrado.' });
        }
        
        await logAction({
            userId: adminUser.id,
            username: adminUser.username,
            action: 'UPDATE_USER',
            details: { updatedUserId: id, updatedUsername: username }
        });

        res.status(200).json(result.rows[0]);
    } catch (err: any) {
        console.error("Erro ao editar usuário:", err.message);
        if (err.code === '23505') { 
            return res.status(400).json({ message: 'Este nome de usuário já está em uso.' });
        }
        res.status(500).json({ message: "Erro no servidor ao editar usuário." });
    }
});

router.patch("/:id/status", checkRole(['coordenador', 'gestor']), checkUserUnitAccess, async (req: Request, res: Response) => {
// ... (Código PATCH inalterado)
    const { id } = req.params;
    const { isActive } = req.body;
    const adminUser = req.user!;

    if (typeof isActive !== 'boolean') {
        return res.status(400).json({ message: "O status (isActive) deve ser um valor booleano (true/false)." });
    }

    try {
        const query = cleanSqlString('UPDATE users SET is_active = $1 WHERE id = $2 RETURNING id, username');
        const result = await pool.query(query, [isActive, id]);
        
        if (result.rowCount === 0) {
            return res.status(404).json({ message: 'Usuário não encontrado.' });
        }
        
        await logAction({
            userId: adminUser.id,
            username: adminUser.username,
            action: isActive ? 'ACTIVATE_USER' : 'DEACTIVATE_USER',
            details: { targetUserId: result.rows[0].id, targetUsername: result.rows[0].username }
        });

        res.status(200).json({ message: `Usuário ${isActive ? 'ativado' : 'desativado'} com sucesso.` });
    } catch (err: any) {
        console.error("Erro ao alterar status do usuário:", err.message);
        res.status(500).json({ message: "Erro no servidor ao alterar status do usuário." });
    }
});

router.post("/reatribuir", checkRole(['coordenador', 'gestor']), async (req: Request, res: Response) => {
// ... (Código POST /reatribuir inalterado)
    const { fromUserId, toUserId } = req.body;
    const adminUser = req.user!;
    const adminUnitId = adminUser.unit_id; 

    if (!fromUserId || !toUserId) {
        return res.status(400).json({ message: 'É necessário informar o usuário de origem e o de destino.' });
    }
    
    if (fromUserId === toUserId) {
        return res.status(400).json({ message: 'Não é possível reatribuir casos para o mesmo usuário.' });
    }
    
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        // CHECAGEM CRÍTICA DE UNIDADE: Verifica se AMBOS os usuários pertencem à unidade do admin.
        const accessQuery = cleanSqlString(`
            SELECT id, unit_id 
            FROM users 
            WHERE id IN ($1, $2) AND unit_id = $3
        `);
        
        const accessCheck = await client.query(accessQuery, [fromUserId, toUserId, adminUnitId]);
        
        if (accessCheck.rowCount !== 2) {
            return res.status(403).json({ message: 'Acesso Proibido. Um ou ambos os usuários não existem ou não pertencem à sua unidade de trabalho.' });
        }
        
        const toUserResultQuery = cleanSqlString('SELECT nome_completo, cargo FROM users WHERE id = $1');
        const toUserResult = await client.query(toUserResultQuery, [toUserId]);
        if (toUserResult.rowCount === 0) {
            throw new Error('Usuário de destino não encontrado.');
        }
        const { nome_completo, cargo } = toUserResult.rows[0];
        const newTecRef = cargo ? `${nome_completo} - ${cargo}` : nome_completo;

        const updateResultQuery = cleanSqlString(
            'UPDATE casos SET "userId" = $1, "tecRef" = $2 WHERE "userId" = $3 AND unit_id = $4'
        );
        const updateResult = await client.query(
            updateResultQuery,
            [toUserId, newTecRef, fromUserId, adminUnitId] 
        );

        await client.query('COMMIT');

        await logAction({
            userId: adminUser.id,
            username: adminUser.username,
            action: 'REASSIGN_CASES',
            details: { fromUserId, toUserId, casesCount: updateResult.rowCount, unitId: adminUnitId }
        });

        res.status(200).json({ message: `${updateResult.rowCount} caso(s) foram reatribuídos com sucesso.` });

    } catch (err: any) {
        await client.query('ROLLBACK');
        console.error("Erro ao reatribuir casos:", err.message);
        res.status(500).json({ message: "Erro no servidor ao reatribuir casos." });
    } finally {
        client.release();
    }
});

export default router;

