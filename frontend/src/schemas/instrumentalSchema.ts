// frontend/src/schemas/instrumentalSchema.ts

import { z } from 'zod';

// =======================================================================
// 1. SCHEMAS ANINHADOS (Auxílios Solicitados - JSONB)
// =======================================================================

const auxilioNatalidadeSchema = z.object({
    kit_enxoval: z.boolean().default(false),
    pecunia_custo_enxoval: z.boolean().default(false),
});

const auxilioVulnerabilidadeSchema = z.object({
    ajuda_de_custo: z.boolean().default(false),
    itens_necessidades_basicas: z.boolean().default(false),
    aluguel_social: z.boolean().default(false),
    documentacao_civil: z.boolean().default(false),
    itens_uso_cotidiano: z.boolean().default(false),
});

const auxilioCalamidadeSchema = z.object({
    beneficios_materiais: z.boolean().default(false),
});


// =======================================================================
// 2. SCHEMA PRINCIPAL DO REQUERIMENTO BE (COMPLETO)
// =======================================================================

export const requerimentoBESchema = z.object({
    // VÍNCULO E DADOS CHAVE
    caso_id: z.number({ 
        // 🛑 CORREÇÃO FINAL: Usamos a mensagem de erro de tipo como "message" no objeto de configuração.
        // Isso resolve o "invalid_type_error does not exist" na sua versão.
        message: "O vínculo com o prontuário é obrigatório (deve ser um número)."
    })
        .int("ID do caso deve ser um número inteiro.")
        .positive("ID do caso inválido.")
        .nullable()
        .refine(val => val !== null && val > 0, { 
            message: "O vínculo com o prontuário é obrigatório para salvar." 
        }),
    
    // CAMPOS DE VALOR E STATUS (Controlados pelo RHF)
    valor_concessao: z.number().min(0, "O valor deve ser R$ 0,00 ou superior.").default(0),
    
    // 🛑 CORREÇÃO FINAL ZOD ENUM: Removemos todo o segundo argumento (params) para resolver o erro de overload.
    // A validação de obrigatoriedade será feita implicitamente se o campo for undefined/null.
    parecer_status: z.enum(["DEFERIDO", "INDEFERIDO", "EM_ANDAMENTO"]) 
        .default("EM_ANDAMENTO"), 
    
    // DADOS PESSOAIS DO REQUERENTE (Para JSONB)
    requerente_nome: z.string().min(3, "Nome do requerente é obrigatório.").max(255),
    dn: z.string().min(1, "Data de Nascimento é obrigatória.").regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de data inválido (YYYY-MM-DD)."),
    rg: z.string().max(30).nullable().optional(),
    cpf: z.string().max(14).nullable().optional(), 
    nis: z.string().max(20).nullable().optional(),
    telefone: z.string().max(30).nullable().optional(),
    
    // DADOS DE ENDEREÇO (Para JSONB)
    endereco_completo: z.string().min(5, "O endereço completo é obrigatório.").max(255),
    bairro: z.string().max(100).nullable().optional(),
    ponto_referencia: z.string().max(255).nullable().optional(),
    
    // OUTRAS VARIÁVEIS DE ANÁLISE E INFORMAÇÕES
    rendaTotal: z.number().min(0, "A renda total deve ser 0 ou superior.").default(0),
    membrosFamilia: z.number().int().min(1, "Deve haver no mínimo 1 membro na família.").default(1),
    familia_possui_cadastro: z.boolean().default(false),
    data_solicitacao: z.string().min(1, "Data da solicitação é obrigatória.").regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de data inválido (YYYY-MM-DD)."),
    
    // AUXÍLIOS (Aninhados)
    auxilio_natalidade: auxilioNatalidadeSchema,
    auxilio_vulnerabilidade: auxilioVulnerabilidadeSchema,
    auxilio_calamidade: auxilioCalamidadeSchema,

    // CONTEÚDO TÉCNICO
    observacao_requerente: z.string().max(500).nullable().optional(),
    relato_caso_conteudo: z.string().min(50, "O relato do caso é obrigatório (mínimo 50 caracteres).").max(3000),
    parecer_social_conteudo: z.string().min(50, "O parecer social é obrigatório (mínimo 50 caracteres).").max(3000),

    // DADOS BANCÁRIOS (Condicionais, mas tratados como opcionais no Zod)
    agencia_bancaria: z.string().max(20).nullable().optional(),
    conta_bancaria: z.string().max(50).nullable().optional(),
});


export type RequerimentoBEFormValues = z.infer<typeof requerimentoBESchema>;

// Exporta o schema com o nome correto para uso no useRequerimentoBE.ts
export const instrumentalFormSchema = requerimentoBESchema;