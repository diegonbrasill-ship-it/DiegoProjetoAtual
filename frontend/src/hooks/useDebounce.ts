// frontend/src/hooks/useDebounce.ts (CORRIGIDO)

import { useState, useEffect } from 'react';

/**
 * Hook personalizado para aplicar o debounce a um valor.
 * Retorna o valor somente após o 'delay' ter passado desde a última alteração.
 * * @param value O valor a ser debounced (qualquer tipo).
 * @param delay O tempo de espera em milissegundos.
 * @returns O valor debounced.
 */
export default function useDebounce<T>(value: T, delay: number): T {
    const [debouncedValue, setDebouncedValue] = useState(value);

    useEffect(() => {
        // Configura o timer para atualizar o valor debounced após o delay
        const handler = setTimeout(() => {
            setDebouncedValue(value);
        }, delay);
        
        // 🛑 FUNÇÃO DE LIMPEZA (CRÍTICA):
        // Cancela o timer se 'value' mudar ou se o componente for desmontado.
        // O useEffect só retorna esta função de cleanup (void).
        return () => {
            clearTimeout(handler);
        };
    }, [value, delay]);

    return debouncedValue;
}