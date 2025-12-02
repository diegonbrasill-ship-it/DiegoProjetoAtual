// frontend/src/contexts/AuthContext.tsx

import React, { createContext, useState, useContext, useEffect, ReactNode } from 'react';
import { login as apiLogin } from '../services/api';

// 🚨 CORREÇÃO V.46: Interface User atualizada para 'roles' (plural, array)
interface User {
  id: number;
  username: string;
  roles: string[]; // <-- AGORA É ROLES (plural)
  nome_completo: string;
  cargo: string;
  unit_id: number | null; 
}

interface AuthContextType {
  isAuthenticated: boolean;
  user: User | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Função auxiliar para normalizar a estrutura do usuário do JWT/Response
const normalizeUser = (userData: any): User => {
    // 🚨 V.46b: Garante que 'roles' seja um array, mesmo que o token tenha 'role' singular.
    const rolesArray = Array.isArray(userData.roles) 
       ? userData.roles 
       : (typeof userData.role === 'string' ? [userData.role] : []); 
    
    // 🚨 V.46b: Garante que unit_id é Number ou null, e não string ou undefined.
    const safeUnitId = 
        typeof userData.unit_id === 'number' && userData.unit_id > 0
            ? userData.unit_id
            : (userData.unit_id ? Number(userData.unit_id) : null);

    return {
        ...userData,
        roles: rolesArray,
        unit_id: safeUnitId,
    } as User;
};


export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // 🛑 CORREÇÃO CRÍTICA DO LOGOUT LOOP: Aumentando o delay de inicialização.
    const initializeAuth = async () => {
      await new Promise(resolve => setTimeout(resolve, 400)); 

      try {
        const token = localStorage.getItem('token');
        const userData = localStorage.getItem('user');

        if (token && userData && userData !== 'null') {
          const parsedUser = JSON.parse(userData);
          const safeUser = normalizeUser(parsedUser);
          setUser(safeUser);
        }
      } catch (error) {
        console.error("Falha ao ler dados do localStorage. Limpando sessão.", error);
        localStorage.clear(); 
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    initializeAuth();
  }, []);

  const login = async (username: string, password: string) => {
    const response = await apiLogin(username, password);

    // 🚨 V.46b: Normaliza o usuário antes de salvar no estado e Local Storage.
    const safeUserToStore: User = normalizeUser(response.user);

    localStorage.setItem('token', response.token);
    localStorage.setItem('user', JSON.stringify(safeUserToStore));

    setUser(safeUserToStore);
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    // 🛑 MELHORIA: Forçar o redirecionamento para o login após a limpeza
    window.location.replace('/login'); 
  };

  return (
    <AuthContext.Provider value={{ isAuthenticated: !!user, user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  return context;
};

