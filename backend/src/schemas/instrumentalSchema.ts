// backend/src/schemas/instrumentalSchema.ts

import { z, ZodObject, ZodError, ZodIssue } from 'zod'; 
import { NextFunction, Request, Response } from 'express';

// 🛑 CORREÇÃO DE PATH: Ajustando o caminho para a pasta 'constants'
import { PARECER_SOCIAL_BE_TYPE } from '../constants/InstrumentalTypes'; 

// Interface local para garantir que o compilador TS reconheça a estrutura interna do ZodError
interface ZodErrorWithErrors {
    errors: ZodIssue[];
}

// =======================================================================
// 1. UTILITÁRIO DE VERIFICAÇÃO DE TIPO
// =======================================================================
function isZodError(error: unknown): error is ZodError {
    return error instanceof ZodError;
}

// =======================================================================
// 2. DEFINIÇÃO DO SCHEMA DE VALIDAÇÃO (PADRONIZAÇÃO DO TIPO)
// =======================================================================
export const instrumentalSchema = z.object({
    // Caso ID é obrigatório.
    caso_id: z.number().int("Caso ID deve ser um número inteiro.").positive("Caso ID deve ser positivo.")
        .describe("O ID do Caso/Família é obrigatório."),
    
    // CORREÇÃO DE NOMENCLATURA: Usando a constante importada (que deve ser 'Parecer Social BE')
    tipo_instrumental: z.string().nonempty({ message: "Tipo de instrumental não pode ser vazio." })
        .default(PARECER_SOCIAL_BE_TYPE), // Agora usa o valor correto com espaços
    
    assunto: z.string().max(255, { message: "Assunto muito longo (máx. 255 caracteres)." }).nullable().optional(),
    
    conteudo: z.string().nonempty({ message: "Conteúdo do instrumento não pode ser vazio." }),
    
    parecer_status: z.string().nonempty({ message: "Status do parecer é obrigatório." }).default('EM_ANDAMENTO'),
    
    // CORREÇÃO DE ROBUSTEZ (valor_concessao)
    valor_concessao: z.union([z.number().min(0, "O valor não pode ser negativo."), z.literal(''), z.literal(null)])
        .nullable()
        .optional()
        .transform(val => {
            if (val === '' || val === null || val === undefined) return null;
            return val;
        }),
    
    // 🛑 MELHORIA: Garante que, se for enviado, seja pelo menos um objeto, não 'string', 'number', etc.
    dados_concessao_jsonb: z.record(z.string(), z.any()) // Garante que é um objeto (ex: { key: value })
        .nullable()
        .optional()
        .transform(val => {
            // Garante que null ou undefined se tornem null para o DB, caso o optional não capture
            return val || null;
        }),

    unit_id: z.number().int().optional(),
    memo_id: z.number().int().nullable().optional(),
});


export type InstrumentalInput = z.infer<typeof instrumentalSchema>;


// =======================================================================
// 3. MIDDLEWARE REUTILIZÁVEL PARA EXPRESS (Mantido)
// =======================================================================
export const validateSchema = (schema: ZodObject<any>) => (req: Request, res: Response, next: NextFunction) => {
    try {
        const result = schema.parse(req.body); 
        req.body = result;
        next();
    } catch (error) { 
        
        if (isZodError(error)) {
            
            const zodError = error as unknown as ZodErrorWithErrors;
            
            const messages = (zodError.errors || []).map((err: ZodIssue) => { 
                const path = err.path.join('.');
                return `${path}: ${err.message}`;
            }).join('; ');
            
            return res.status(400).json({ 
                message: "Falha na validação dos dados de entrada.",
                errors: messages 
            });
        }
        
        next(error); 
    }
};