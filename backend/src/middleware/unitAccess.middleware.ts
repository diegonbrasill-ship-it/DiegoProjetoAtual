// backend/src/middleware/unitAccess.middleware.ts 

import { Request, Response, NextFunction } from "express";
import { UNIT_ID_CREAS, UNIT_ID_VIGILANCIA } from "../utils/constants"; 
import pool from "../db"; 
import { AuthenticatedUser } from "./auth"; // Importa a interface atualizada (com 'roles')

// Extensão da tipagem Request (mantida)
declare global {
    namespace Express {
        interface Request {
            accessFilter?: {
                whereClause: string;
                params: (string | number)[];
                nextParamIndex: number; 
            };
        }
    }
}


/**
 * Middleware para gerar a cláusula WHERE de restrição de acesso por Unidade.
 * O filtro gerado é PURO (sem alias e sem aspas duplas), e a rota é responsável por aplicar o alias (ex: ci.unit_id).
 * @param tableName O nome da tabela principal a ser filtrada (usado apenas para contexto).
 * @param unitIdColumn O nome da coluna de ID da unidade na tabela (ex: 'unit_id').
 */
export const unitAccessMiddleware = (tableName: string, unitIdColumn: string = 'unit_id') => {
    
    return (req: Request, res: Response, next: NextFunction) => {
        
        const user = req.user as AuthenticatedUser | undefined;
        
        // 🚨 CORREÇÃO V.43 (1/2): Checar se 'user' existe e se 'roles' está presente
        if (!user || !user.roles) {
            // Se o authMiddleware falhou ou não foi executado.
            return res.status(401).json({ message: "Acesso não autorizado: Informação de Usuário ausente ou inválida." });
        }

        // A partir daqui, 'user' é garantidamente definido.

        // 1. Gestor Geral (Sem Filtro)
        // 🚨 CORREÇÃO V.43 (2/2): Usar 'roles' e verificar se o array inclui 'gestor'
        if (user.roles.includes('gestor')) {
            req.accessFilter = {
                whereClause: 'TRUE', 
                params: [],
                nextParamIndex: 1, 
            };
            return next();
        }

        // 2. Checagem de Lotação (Não-Gestor)
        if (user.unit_id === null || user.unit_id === undefined) {
             return res.status(403).json({ message: "Acesso negado. Servidor sem unidade de lotação definida." });
        }
        
        const userUnitId = user.unit_id;
        let unitParams: (string | number)[] = [];
        let unitWhereClause = '';

        // 3. REGRA PADRÃO (ACV)
        unitParams.push(userUnitId); 
        // 🛑 FILTRO PURO: Sem aspas duplas, sem alias.
        unitWhereClause = `${unitIdColumn} = $1`; 

        // 4. REGRA DE EXCEÇÃO CRÍTICA (Vigilância/CREAS)
        if (userUnitId === UNIT_ID_VIGILANCIA) {
            unitParams.push(UNIT_ID_CREAS); 
            // 🛑 FILTRO PURO: Sem aspas duplas, sem alias.
            unitWhereClause = `(${unitIdColumn} = $1 OR ${unitIdColumn} = $2)`;
        }
        
        // 5. Injeta o filtro na requisição.
        req.accessFilter = {
            whereClause: unitWhereClause, 
            params: unitParams,
            nextParamIndex: unitParams.length + 1,
        };

        next();
    };
};