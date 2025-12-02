// backend/src/routes/anexos.ts

import express, { Request, Response, NextFunction } from 'express';
// 🛑 CORREÇÃO: Importações essenciais do Backend
import pool from '../db';
import { authMiddleware } from '../middleware/auth';
import upload from '../middleware/upload'; // Importação do Multer
import { logAction } from '../services/logger';
import { unitAccessMiddleware } from '../middleware/unitAccess.middleware';
import { checkCaseAccess } from '../middleware/caseAccess.middleware';
import path from 'path';
import fs from 'fs';

const router = express.Router();

// 🛑 TIPAGEM AUXILIAR CORRIGIDA (FINAL): Incluindo nextParamIndex
interface AuthRequest extends Request {
    user?: { id: number; username: string; role: string; unit_id: number | null };
    casoId?: string | number;
    // O accessFilter agora usa a tipagem completa requerida pelo unitAccessMiddleware
    accessFilter?: { 
        whereClause: string; 
        params: (string | number)[];
        nextParamIndex: number; // Campo que estava faltando
    };
}

// FUNÇÃO UTILITÁRIA: Limpeza de strings SQL
const cleanSqlString = (sql: string): string => {
    return sql.replace(/\s+/g, ' ').trim();
};

// Middleware auxiliar para checar acesso por anexo ID (Mantido)
async function checkAnexoAccess(req: Request, res: Response, next: express.NextFunction) {
    const { id: anexoIdString } = req.params;
    const accessFilter = (req as AuthRequest).accessFilter;

    const anexoId = parseInt(anexoIdString, 10);
    if (isNaN(anexoId)) {
        return res.status(400).json({ message: 'ID do anexo inválido.' });
    }

    try {
        // 1. Busca o casoId associado ao anexo/demanda
        const casoResultQuery = cleanSqlString('SELECT "casoId", "demandaId" FROM anexos WHERE id = $1');
        const casoResult = await pool.query(casoResultQuery, [anexoId]);
        
        if (casoResult.rowCount === 0) {
            return res.status(404).json({ message: 'Anexo não encontrado.' });
        }
        
        const { casoId, demandaId } = casoResult.rows[0];
        let idToCheck: string | number | null = casoId;

        if (!idToCheck && demandaId) {
            const demandaQuery = cleanSqlString('SELECT caso_associado_id FROM demandas WHERE id = $1');
            const demandaResult = await pool.query(demandaQuery, [demandaId]);
            idToCheck = demandaResult.rows[0]?.caso_associado_id;
        }

        if (!idToCheck) {
            return res.status(403).json({ message: 'Acesso Proibido. Anexo sem vínculo de caso.' });
        }

        // 2. Checa a permissão de unidade para o caso (lógica do checkCaseAccess)
        // 🛑 CORREÇÃO TIPAGEM: params deve aceitar string|number
        const params: (string | number)[] = [idToCheck]; // ID do Caso é $1
        // 🛑 CORREÇÃO CONST: Mudar para LET
        let unitWhere = accessFilter!.whereClause;
        
        if (accessFilter!.whereClause !== 'TRUE') {
            const filterParams = accessFilter!.params;
            let currentParamIndex = params.length; // 1 (pois $1 é o idToCheck)
            
            // Remapeamento seguro para o $2, $3...
            for (let i = 0; i < filterParams.length; i++) {
                const oldPlaceholder = new RegExp(`\\$${i + 1}`, 'g');
                const newPlaceholder = `$${currentParamIndex + 1 + i}`;
                unitWhere = unitWhere.replace(oldPlaceholder, newPlaceholder);
            }
            
            params.push(...filterParams); 
            unitWhere = `AND ${unitWhere}`; // Adiciona o AND para concatenar com o ID
        } else {
            unitWhere = '';
        }
        
        const checkQuery = cleanSqlString(`SELECT id FROM casos WHERE id = $1 ${unitWhere}`);
        const checkResult = await pool.query(checkQuery, params);

        if (checkResult.rowCount === 0) {
            return res.status(403).json({ message: "Acesso Proibido. O anexo pertence a um caso fora da sua unidade de atuação." });
        }

        (req as AuthRequest).casoId = idToCheck;
        next();

    } catch (error) {
        console.error("Erro na checagem de acesso de anexo:", error);
        res.status(500).json({ message: "Erro de validação de acesso ao anexo." });
    }
}


// APLICAÇÃO GERAL DOS MIDDLEWARES DE SEGURANÇA NA ROTA
router.use(authMiddleware, unitAccessMiddleware('casos', 'unit_id'));


// =======================================================================
// ROTA para listar os anexos de um CASO (Adicionando CATEGORIA)
// =======================================================================
router.get('/casos/:casoId', async (req: Request, res: Response) => {
    const { casoId } = req.params;
    const accessFilter = (req as AuthRequest).accessFilter; // ACV garantido pelo router.use()
    
    const parsedId = parseInt(casoId, 10);
    if (isNaN(parsedId)) {
        console.error(`ERRO: casoId inválido recebido: ${casoId}`);
        return res.status(400).json({ message: 'ID de caso inválido.' });
    }

    try {
        // 🛑 CORREÇÃO ACV: Checa se o caso ID pertence à unidade do usuário antes de listar anexos.
        if (accessFilter!.whereClause !== 'TRUE') {
            // 1. Prepara parâmetros de checagem
            const checkParams: (string | number)[] = [parsedId]; // ID do caso é o $1
            const filterParams = accessFilter!.params;
            let dynamicFilterWhere = accessFilter!.whereClause;
            let currentParamIndex = checkParams.length; // 1
            
            // 2. Remapear $1, $2 do filtro para $2, $3 da query de checagem.
            for (let i = 0; i < filterParams.length; i++) {
                const oldPlaceholder = new RegExp(`\\$${i + 1}`, 'g');
                const newPlaceholder = `$${currentParamIndex + 1 + i}`;
                dynamicFilterWhere = dynamicFilterWhere.replace(oldPlaceholder, newPlaceholder);
            }
            checkParams.push(...filterParams);
            
            const finalCheckQuery = cleanSqlString(`SELECT id FROM casos WHERE id = $1 AND ${dynamicFilterWhere}`);
            
            const checkResult = await pool.query(finalCheckQuery, checkParams);
            
            if (checkResult.rowCount === 0) {
                return res.status(403).json({ message: 'Acesso Proibido. Caso fora da sua unidade.' });
            }
        }
        
        // Se a checagem passar ou for Gestor Geral, lista os anexos.
        const query = cleanSqlString(`
            SELECT
                anex.id, anex."nomeOriginal", anex."tamanhoArquivo", 
                anex."dataUpload", anex.descricao, anex.categoria, usr.username AS "uploadedBy"
            FROM anexos anex
            LEFT JOIN users usr ON anex."userId" = usr.id
            WHERE anex."casoId" = $1 
            ORDER BY anex."dataUpload" DESC;
        `);
        
        const result = await pool.query(query, [parsedId]);
        res.json(result.rows);
    } catch (err: any) {
        console.error(`Erro ao listar anexos: ${err.message}`);
        res.status(500).json({ message: 'Erro ao buscar anexos.' });
    }
});

// =======================================================================
// ROTA: Upload de anexo para um CASO (Suporte Multi-Arquivo e Metadados)
// =======================================================================
router.post(
    '/upload/caso/:casoId', 
    checkCaseAccess('params', 'casoId'), 
    upload.any(), 
    async (req: AuthRequest, res: Response) => {
        
        const files = req.files as Express.Multer.File[];
        const { casoId } = req.params;
        const { id: userId, username } = req.user!;
        const userUnitId = req.user!.unit_id; // unit_id é number | null
        
        if (!files || files.length === 0) {
            return res.status(400).json({ message: 'Nenhum arquivo foi enviado ou processado.' });
        }
        
        const uploadedAnexos = [];
        const filesToCleanUp: string[] = []; 
        let errorOccurred = false;

        try {
            // LOOP PARA PROCESSAR CADA ARQUIVO E SUA CATEGORIA
            for (let i = 0; i < files.length; i++) {
                const uploadedFile = files[i];
                filesToCleanUp.push(uploadedFile.path); 
                
                // Pega a categoria do corpo, baseada na convenção de nomeclatura do frontend (categoria-0, categoria-1...)
                const categoria = req.body[`categoria-${i}`] || 'OUTROS'; 
                
                const { originalname, filename, path: filePath, mimetype, size } = uploadedFile;

                const query = cleanSqlString(`
                    INSERT INTO anexos 
                    ("casoId", "userId", "nomeOriginal", "nomeArmazenado", "caminhoArquivo", "tipoArquivo", "tamanhoArquivo", descricao, categoria, "dataUpload")
                    VALUES 
                      ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
                    RETURNING id, "nomeOriginal";
                `);
                
                const result = await pool.query(query, [
                    casoId, userId, originalname, filename, filePath, mimetype, size, null, categoria // null para descricao
                ]);
                
                const novoAnexo = result.rows[0];
                uploadedAnexos.push(novoAnexo);

                await logAction({
                    userId,
                    username,
                    action: 'UPLOAD_CASE_ATTACHMENT',
                    details: { casoId, anexoId: novoAnexo.id, nomeArquivo: novoAnexo.nomeOriginal, categoria, unitId: userUnitId }
                });
            }

            res.status(201).json({ message: `${uploadedAnexos.length} arquivo(s) enviado(s) com sucesso!`, anexos: uploadedAnexos });
        } catch (err: any) {
            errorOccurred = true;
            console.error(`Erro ao salvar informações do anexo no banco de dados: ${err.message}`);
            res.status(500).json({ message: 'Erro no servidor ao registrar os anexos.' });
        } finally {
             // Limpeza: Se ocorreu algum erro (DB ou outro), deleta todos os arquivos
            if (errorOccurred || uploadedAnexos.length === 0 && filesToCleanUp.length > 0) {
                filesToCleanUp.forEach(filePath => {
                    try {
                        fs.unlinkSync(filePath);
                        console.log(`Arquivo deletado do disco: ${path.basename(filePath)}`);
                    } catch (e) {
                        console.error(`Falha ao deletar arquivo ${path.basename(filePath)}:`, e);
                    }
                });
            }
        }
    }
);

// =======================================================================
// ROTA: Upload de anexo para uma DEMANDA (Mantido)
// =======================================================================
router.post(
    '/upload/demanda/:demandaId',
    upload.single('anexo'),
    async (req: AuthRequest, res: Response) => {
        if (!req.file) {
            return res.status(400).json({ message: 'Nenhum arquivo foi enviado.' });
        }

        const { demandaId } = req.params;
        const { descricao } = req.body;
        const { id: userId, username } = req.user!;
        const userUnitId = req.user!.unit_id;
        const uploadedFile = req.file as Express.Multer.File;
        const { originalname, filename, path: filePath, mimetype, size } = uploadedFile;

        try {
            // CORREÇÃO DO SCHEMA SQL
            const query = cleanSqlString(`
                INSERT INTO anexos
                  ("demandaId", "userId", "nomeOriginal", "nomeArmazenado", "caminhoArquivo", "tipoArquivo", "tamanhoArquivo", descricao, "dataUpload")
                VALUES
                  ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
                RETURNING id, "nomeOriginal";
            `);
            const result = await pool.query(query, [
                demandaId, userId, originalname, filename, filePath, mimetype, size, descricao
            ]);
            const novoAnexo = result.rows[0];

            await logAction({
                userId,
                username,
                action: 'UPLOAD_DEMAND_ATTACHMENT',
                details: { demandaId, anexoId: novoAnexo.id, nomeArquivo: novoAnexo.nomeOriginal, unitId: userUnitId }
            });

            res.status(201).json({ message: 'Arquivo enviado com sucesso!', anexo: novoAnexo });
        } catch (err: any) {
            console.error(`Erro ao anexar arquivo à demanda ${demandaId}: ${err.message}`);
            // Em caso de falha no DB, deleta o arquivo do disco.
            try {
                 fs.unlinkSync(uploadedFile.path);
            } catch (e) {
                 console.error('Falha ao deletar arquivo após erro no DB (Demanda):', e);
            }
            res.status(500).json({ message: 'Erro no servidor ao registrar o anexo.' });
        }
    }
);


// =======================================================================
// ROTA para permitir o DOWNLOAD de um anexo (Mantido)
// =======================================================================
router.get('/download/:id', checkAnexoAccess, async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    const { id: userId, username } = req.user!;
    const userUnitId = req.user!.unit_id;
    const casoId = req.casoId; 

    try {
        const query = cleanSqlString(`SELECT "caminhoArquivo", "nomeOriginal" FROM anexos WHERE id = $1`);
        const result = await pool.query(query, [id]);

        if (result.rowCount === 0) {
            return res.status(404).json({ message: 'Anexo não encontrado.' });
        }

        const anexo = result.rows[0];
        const filePath = path.resolve(anexo.caminhoArquivo);
        
        await logAction({
            userId,
            username,
            action: 'DOWNLOAD_ATTACHMENT',
            details: { anexoId: id, nomeArquivo: anexo.nomeOriginal, casoId, unitId: userUnitId }
        });


        if (fs.existsSync(filePath)) {
            res.download(filePath, anexo.nomeOriginal, (err) => {
                if (err) {
                    console.error('Erro durante o download do arquivo:', err);
                }
            });
        } else {
            console.error(`Arquivo não encontrado no disco: ${filePath}`);
            res.status(404).json({ message: 'Arquivo não encontrado no servidor.' });
        }
    } catch (err: any) {
        console.error(`Erro ao processar download do anexo ${id}: ${err.message}`);
        res.status(500).json({ message: 'Erro ao processar download.' });
    }
});


export default router;

