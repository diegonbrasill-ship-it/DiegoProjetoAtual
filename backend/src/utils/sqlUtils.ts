// backend/src/utils/sqlUtils.ts

/**
 * Tipos de Perfis de Acesso Válidos (Roles do Back-end).
 * Usamos essas strings em todo o sistema para checagem de permissão.
 */
export type UserRole = 'gestor' | 'coordenador' | 'tecnico_superior' | 'tecnico_medio' | 'vigilancia' | 'tecnico';

/**
 * Função de Limpeza SQL Extrema: Remove quebras de linha e múltiplos espaços.
 * Essencial para remover o erro 'syntax error at or near " "'.
 */
export const cleanSqlString = (sql: string): string => {
    return sql.replace(/\s+/g, ' ').trim();
};

export const toNullIfEmpty = (value: any): any => {
    // Se o valor for estritamente nulo ou indefinido, retorna null.
    if (value === null || value === undefined) {
        return null;
    }
    
    // Se for string, remove espaços e verifica se está vazio
    if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed === '') {
            return null;
        }
        // Se for uma string numérica (ex: "100"), converte para Number.
        if (!isNaN(Number(trimmed))) {
            return Number(trimmed);
        }
        return trimmed;
    }
    
    // Se for número (NaN), verifica se é para retornar null
    if (typeof value === 'number') {
        if (isNaN(value)) {
            return null;
        }
        return value;
    }

    // Para objetos e booleanos, retorna o valor original.
    return value;
};

/**
 * Aplica coerção para Integer ou mantém NULL. Usado para garantir que o pool.query
 * receba number ou null para colunas INTEGER.
 */
export const coerceToIntOrNull = (value: string | number | null | undefined): number | null => {
    if (value === null || value === undefined) return null;
    const num = Number(value); 
    if (isNaN(num) || String(value).trim() === '') return null; // Trata NaN e string vazia
    return Math.floor(num); // Retorna number ou null
};