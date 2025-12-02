// backend/src/middleware/auth.ts (VERSÃO FINAL ESTABILIZADA)

import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { UNIT_ID_CREAS } from "../utils/constants"; 

export type UserRole = 'gestor' | 'coordenador' | 'tecnico_superior' | 'tecnico_medio' | 'vigilancia' | 'administrador' | 'tecnico_cras'; // Adicionei 'tecnico_cras' para completude

// 🚨 CORREÇÃO V.42: Alteração da interface para usar 'roles' (plural e array)
export interface AuthenticatedUser { 
  id: number;
  username: string;
  roles: (UserRole | string)[]; // Agora é 'roles' no plural, esperando um array de strings
  unit_id: number | null; 
}

interface TokenPayload extends AuthenticatedUser {
  iat: number;
  exp: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export const authMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const { authorization } = req.headers;

  if (!authorization) {
    return res.status(401).json({ message: "Token de autenticação não fornecido." });
  }

  const [, token] = authorization.split(" ");

  try {
    const secret = process.env.JWT_SECRET || 'seu_segredo_padrao_para_testes';
    const data = jwt.verify(token, secret);
    
    // Desestruturações
    const { id, username, unit_id } = data as TokenPayload;
    
    // 🚨 CORREÇÃO V.82: Lógica Robusta para ler o campo 'roles' do JWT
    const tokenData = data as any; 
    let rolesFromToken: string[] = [];

    // 1. Tenta ler o campo 'roles' (plural) no payload, seja array ou string.
    if (Array.isArray(tokenData.roles)) {
        rolesFromToken = tokenData.roles.map((r: string) => r.toLowerCase());
    } else if (typeof tokenData.roles === 'string') {
        rolesFromToken = [tokenData.roles.toLowerCase()];
    } else if (typeof tokenData.role === 'string') {
        // 2. Fallback para o campo 'role' (singular), que o código antigo esperava.
        rolesFromToken = [tokenData.role.toLowerCase()];
    } else {
        // Default seguro: array vazio.
        rolesFromToken = []; 
    }

    const safeUnitId = unit_id ?? null;

    // 🛑 CORREÇÃO DE TIPAGEM: Injeta o usuário com o array de roles correto.
    req.user = { 
        id, 
        username, 
        roles: rolesFromToken, // Injeta o array de roles
        unit_id: safeUnitId 
    }; 

    return next();
  } catch {
    // Erro no Token: Lançamos o 401, que o frontend interpreta.
    return res.status(401).json({ message: "Token inválido ou expirado." });
  }
};

/**
 * Middleware para checagem de permissão básica por role
 */
export const checkRole = (allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    // 🚨 AJUSTE: O middleware agora checa o array 'roles'
    const userRoles = req.user?.roles;

    if (!userRoles || !userRoles.some(role => allowedRoles.includes(role))) {
      return res.status(403).json({ message: "Acesso negado. Você não tem permissão para esta ação." });
    }

    return next();
  };
};


/**
 * Middleware que garante que o usuário pertença EXCLUSIVAMENTE à unidade CREAS (Unit ID 1).
 */
export const authorizeCreasOnly = (req: Request, res: Response, next: NextFunction) => {
    const user = req.user;
    const userUnitId = user?.unit_id;
    // 🚨 AJUSTE: Checa se o usuário possui o papel 'gestor' no array 'roles'
    const isGestor = user?.roles.includes('gestor'); 

    if (isGestor) {
        return next();
    }
    
    if (!user || userUnitId !== UNIT_ID_CREAS) {
        console.warn(`Tentativa de acesso MSE não autorizado. User Unit: ${userUnitId}`);
        return res.status(403).json({ 
            message: "Acesso restrito. Este módulo é exclusivo para a unidade CREAS." 
        });
    }

    next();
};

