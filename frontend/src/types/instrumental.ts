// frontend/src/types/instrumental.ts

import { z } from "zod";

// Tipagem de Suporte (deve ser replicada em services/api.ts, se necessário)
export interface CasoBuscaRapida {
    id: number;
    nome: string;
    cpf: string | null;
    nis: string | null;
}

// 🛑 Tipagem de Retorno Detalhada da API para edição (CORRIGIDA)
export interface InstrumentalDetalheTypeLocal {
    id: number;
    caso_id: number | null;
    valor_concessao: number | string | null;
    parecer_status: string;
    dados_concessao_jsonb: any; // Conteúdo completo do formulário salvo
    
    // 🛑 PROPRIEDADES ADICIONADAS (Resolve PrintParecerSocial.tsx)
    tipo_instrumental: string;
    assunto: string | null;
    servidor_nome: string;
    data_instrumental: string;
    memo_id: number | null;
}

// Tipagem de Extensão (usada no hook de Lookup)
export interface CasoBuscaCompletaRuntime extends CasoBuscaRapida {
    // Endereço
    endereco: string | null | undefined;
    enderecoCompleto?: string | null | undefined; // Fallback 1
    logradouro?: string | null | undefined; // Fallback 2
    bairro: string | null | undefined;
    ponto_referencia: string | null | undefined; // Já existia
    pontoReferencia?: string | null | undefined; // Fallback
    
    // Identificação
    dn: string | null | undefined;
    dataNascimento?: string | null | undefined; // Fallback para data de nascimento
    data_nascimento?: string | null | undefined; // Fallback para data de nascimento (snake_case)
    rg: string | null | undefined;
    
    // Contato
    telefone: string | null | undefined; 
    contatoPrincipal?: string | null | undefined; // Fallback
}

// 🟢 NOVO: Interface de Retorno do Algoritmo (Resultado Analise)
export interface ResultadoAnalise {
    pontuacao_risco: number; // 0 a 100
    status_elegibilidade: 'ELEGIVEL' | 'ALERTA' | 'INADEQUADO'; 
    justificativa_algoritmo: string;
}

export interface InstrumentalPayload {
    caso_id: number | null; 
    tipo_instrumental: string | null;
    assunto: string | null;
    conteudo: string;
    parecer_status: string;
    unit_id: number;
    // Campos injetados pelo RequerimentoBE.tsx:
    valor_concessao?: number; 
    dados_concessao_jsonb?: any; 
}

// =======================================================================
// SCHEMAS ZOD (REPLICANDO E CENTRALIZANDO DEFINIÇÕES)
// =======================================================================

const STATUS_PARECER = ["DEFERIDO", "INDEFERIDO", "EM_ANDAMENTO"] as const;

export const AuxilioNatalidadeSchema = z.object({ 
    kit_enxoval: z.boolean().default(false),
    pecunia_custo_enxoval: z.boolean().default(false),
});
export const AuxilioVulnerabilidadeSchema = z.object({ 
    ajuda_de_custo: z.boolean().default(false),
    itens_necessidades_basicas: z.boolean().default(false),
    aluguel_social: z.boolean().default(false),
    documentacao_civil: z.boolean().default(false),
    itens_uso_cotidiano: z.boolean().default(false),
});
export const AuxilioCalamidadeSchema = z.object({ 
    beneficios_materiais: z.boolean().default(false),
});


export const requerimentoBESchema = z.object({
    // CAMPOS NUMÉRICOS OBRIGATÓRIOS (Zod espera number, mas RHF lida com inputs string)
    rendaTotal: z.number().min(0, "Renda deve ser um valor válido.").default(0),
    membrosFamilia: z.number().int().min(1, "O número de membros deve ser no mínimo 1.").default(1),
    valor_concessao: z.number().min(0, "O valor deve ser zero ou positivo.").default(0),
    
    // CAMPOS OBRIGATÓRIOS DE CONTEÚDO
    requerente_nome: z.string().min(3, "Nome do requerente é obrigatório.").max(255),
    dn: z.string().refine(val => val === '' || /^\d{4}-\d{2}-\d{2}$/.test(val), "Formato de data inválido (YYYY-MM-DD).")
    .optional()
    .or(z.literal('')) // Permite explicitamente a string vazia
    .superRefine((val, ctx) => {
        if (!val || val.length === 0) {
             ctx.addIssue({ 
                 code: z.ZodIssueCode.custom, 
                 message: "Data de Nascimento é obrigatória.", 
                 path: ['dn'] 
             });
        }
    }),
    endereco_completo: z.string().min(10, "Endereço é obrigatório."),
    relato_caso_conteudo: z.string().min(50, "O Breve Relato é obrigatório (mínimo 50 caracteres).").default(''),
    parecer_social_conteudo: z.string().min(50, "O Parecer Social é obrigatório (mínimo 50 caracteres).").default(''), 

    // AUXÍLIOS
    auxilio_natalidade: AuxilioNatalidadeSchema,
    auxilio_vulnerabilidade: AuxilioVulnerabilidadeSchema,
    auxilio_calamidade: AuxilioCalamidadeSchema,

    // CAMPOS OPCIONAIS/SANITIZE
    rg: z.string().optional().or(z.literal('')), 
    cpf: z.string().optional().or(z.literal('')), 
    nis: z.string().optional().or(z.literal('')),
    telefone: z.string().optional().or(z.literal('')), 
    bairro: z.string().optional().or(z.literal('')),
    ponto_referencia: z.string().optional().or(z.literal('')),
    data_solicitacao: z.string().min(1, "Data da solicitação é obrigatória.").regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de data inválido (YYYY-MM-DD)."),
    observacao_requerente: z.string().optional().or(z.literal('')),
    familia_possui_cadastro: z.boolean().default(false), 
    
    // STATUS E DADOS BANCÁRIOS
    parecer_status: z.enum(STATUS_PARECER).default("EM_ANDAMENTO").refine(val => STATUS_PARECER.includes(val), { message: "Selecione um status válido." }),
    agencia_bancaria: z.string().optional().or(z.literal('')),
    conta_bancaria: z.string().optional().or(z.literal('')),
    
    // 🛑 CORREÇÃO FINAL CASO_ID (Resolve erros de 'val is possibly undefined' em refinamentos)
    // 🛑 CORREÇÃO FINAL CASO_ID (V.47: Simplifica a validação para o caso number|null)
    caso_id: z.number().nullable().optional()
        .refine(val => {
            // Permite null, mas se for number, deve ser > 0
            return val === null || (typeof val === 'number' && val > 0);
        }, { message: "O vínculo com o prontuário é obrigatório para salvar (ID deve ser > 0)." }),

}).superRefine((data, ctx) => {
    // Regras de validação de negócio para status DEFERIDO (inalterado)
    if (data.parecer_status === 'DEFERIDO') {
        if (data.valor_concessao <= 0) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Para DEFERIR, o valor da concessão deve ser maior que zero.", path: ['valor_concessao'] });
        }
        if (!data.agencia_bancaria || data.agencia_bancaria.trim().length === 0) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: "A agência bancária é obrigatória para DEFERIMENTO.", path: ['agencia_bancaria'] });
        }
        if (!data.conta_bancaria || data.conta_bancaria.trim().length === 0) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: "A conta/PIX é obrigatória para DEFERIMENTO.", path: ['conta_bancaria'] });
        }
    }
});

export type RequerimentoBEFormValues = z.infer<typeof requerimentoBESchema>;