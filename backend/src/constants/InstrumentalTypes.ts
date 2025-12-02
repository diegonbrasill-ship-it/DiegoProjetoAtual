// backend/src/constants/InstrumentalTypes.ts

// 🛑 CORREÇÃO DE NOMENCLATURA: Valor exato que o PostgreSQL espera
export const PARECER_SOCIAL_BE_TYPE = 'Parecer Social BE'; 
export const MEMORANDO_TYPE = 'MEMORANDO';

export const INSTRUMENTAL_TYPES = {
    PARECER_SOCIAL_BE: PARECER_SOCIAL_BE_TYPE, 
    MEMORANDO: MEMORANDO_TYPE,
} as const;

export type InstrumentalType = typeof PARECER_SOCIAL_BE_TYPE | typeof MEMORANDO_TYPE;