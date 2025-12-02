// backend/src/services/analiseBE.service.ts

// Definição da interface de retorno do algoritmo
export interface ResultadoAnalise {
    pontuacao_risco: number; // 0 a 100
    status_elegibilidade: 'ELEGIVEL' | 'ALERTA' | 'INADEQUADO'; // Classificação alinhada ao SUAS
    justificativa_algoritmo: string;
}

// 🛑 NOVA INTERFACE DE ENTRADA: Garante acesso seguro às propriedades
interface DadosRequerimentoInput {
    rendaTotal?: number;
    membrosFamilia?: number;
    familia_possui_cadastro?: boolean;
    
    // Campos que podem vir do Prontuário mestre (e podem não existir no JSONB)
    totalCriancas?: number;
    existePCD?: boolean;
    despesasEssenciaisElevadas?: boolean;

    auxilios_solicitados?: {
        natalidade?: { kit_enxoval?: boolean, pecunia_custo_enxoval?: boolean };
        vulnerabilidade?: any;
        calamidade?: any;
    };
}

// =======================================================================
// 🔎 PAINEL DE ANÁLISE DE RISCO – CONFORME SUAS / PNAS / CNAS 33/2011
// =======================================================================
// 🛑 ATENÇÃO: Valores de referência mantidos conforme o código original,
// embora devam ser auditados contra as normas federais/municipais vigentes.
const RENDA_LIMITE_EXTREMA_POBREZA = 218.00; // Máximo para 50pts
const RENDA_LIMITE_POBREZA = 660.00;        // Máximo para 30pts
const RENDA_LIMITE_ANALISE = 1000.00;      // Máximo para 10pts
const PONTUACAO_MAXIMA = 100;

/**
 * Calcula a elegibilidade e pontuação de risco para Benefícios Eventuais.
 * A pontuação serve como apoio técnico e não substitui a avaliação socioassistencial.
 * @param dadosRequerimento O bloco JSONB de dados do requerimento.
 * @param valorConcessao O valor financeiro solicitado.
 * @returns {ResultadoAnalise} O status de elegibilidade e a pontuação de risco.
 */
export function calcularElegibilidade(dadosRequerimento: DadosRequerimentoInput, valorConcessao: number): ResultadoAnalise {
    let pontuacao = 0;
    const fatores: string[] = [];

    // 🛑 GARANTIA DE ROBUSTEZ NUMÉRICA E DEFAULT (uso seguro das propriedades)
    const rendaTotal = Number(dadosRequerimento.rendaTotal) || 0;
    const membrosFamilia = Number(dadosRequerimento.membrosFamilia) || 1;
    const rendaPerCapita = rendaTotal / membrosFamilia;
    const auxSolicitados = dadosRequerimento.auxilios_solicitados || {};


    // ===================================================================
    // 1. RENDA E VULNERABILIDADE MATERIAL (Faixas PBF/SUAS)
    // ===================================================================
    if (rendaPerCapita <= RENDA_LIMITE_EXTREMA_POBREZA) {
        pontuacao += 50;
        fatores.push("Família em extrema pobreza (≤ R$ 218,00) – 50pts");
    } 
    else if (rendaPerCapita <= RENDA_LIMITE_POBREZA) {
        pontuacao += 30;
        fatores.push("Família em situação de pobreza (≤ R$ 660,00) – 30pts");
    } 
    else if (rendaPerCapita <= RENDA_LIMITE_ANALISE) {
        pontuacao += 10;
        fatores.push("Renda dentro da faixa analisável (≤ R$ 1.000,00) – 10pts");
    } 
    else {
        // Acima de 1000 → não exclui, mas aciona alerta para análise
        fatores.push("Renda acima da faixa analisável (> R$ 1.000,00)");
    }

    // ===================================================================
    // 2. SITUAÇÃO FAMILIAR – DEPENDÊNCIA E VULNERABILIDADE PERMANENTE
    // ===================================================================

    // Crianças (5 pontos por criança, máximo de 20pts)
    const qtdCriancas = Number(dadosRequerimento.totalCriancas) || 0;
    if (qtdCriancas > 0) {
        const pontosCriancas = Math.min(qtdCriancas * 5, 20);
        pontuacao += pontosCriancas;
        fatores.push(`${qtdCriancas} criança(s) na família – ${pontosCriancas}pts`);
    }

    // Pessoa com deficiência (Critério legal)
    // 🛑 CORREÇÃO DE ACESSO: Usa operador de coalescência nula para booleanos.
    if (dadosRequerimento.existePCD ?? false) { 
        pontuacao += 20;
        fatores.push("Presença de pessoa com deficiência – 20pts");
    }

    // Situação gestacional / kit natalidade (Prioridade CNAS 33/2011)
    // 🛑 CORREÇÃO DE ACESSO: Usa encadeamento opcional e operador de coalescência.
    const auxNatalidade = auxSolicitados.natalidade?.kit_enxoval || auxSolicitados.natalidade?.pecunia_custo_enxoval;
    if (auxNatalidade) {
        pontuacao += 20;
        fatores.push("Solicitação de Kit Natalidade – 20pts");
    }

    // ===================================================================
    // 3. SITUAÇÃO CADASTRAL E DESPESAS
    // ===================================================================
    
    // Ausência de Cadastro Único / CRAS (Indicador de risco)
    if (!(dadosRequerimento.familia_possui_cadastro ?? false)) {
        pontuacao += 10;
        fatores.push("Família sem registro no CRAS/CadÚnico – 10pts");
    }

    // Despesas essenciais (Indicador de vulnerabilidade circunstancial)
    // 🛑 CORREÇÃO DE ACESSO: Usa operador de coalescência nula para booleanos.
    if (dadosRequerimento.despesasEssenciaisElevadas ?? false) {
        pontuacao += 10;
        fatores.push("Despesas essenciais acima da média (aluguel/medicação) – 10pts");
    }

    // ===================================================================
    // 4. FINALIZAÇÃO DA PONTUAÇÃO E CLASSIFICAÇÃO
    // ===================================================================
    pontuacao = Math.min(pontuacao, PONTUACAO_MAXIMA);

    let status: ResultadoAnalise['status_elegibilidade'];
    let justificativa = "";

    // Classificação final (Recomendado SUAS)
    if (pontuacao >= 70) {
        status = "ELEGIVEL";
        justificativa = `Família com ALTO risco socioeconômico (pontuação ${pontuacao}/100).`;
    } 
    else if (pontuacao >= 40) {
        status = "ALERTA";
        justificativa = `Família com vulnerabilidade MODERADA (pontuação ${pontuacao}/100). Requer análise técnica.`;
    } 
    else {
        status = "INADEQUADO";
        justificativa = `Vulnerabilidade BAIXA (pontuação ${pontuacao}/100). Benefício pode não ser indicado.`;
    }

    justificativa += ` Fatores: ${fatores.join("; ")}.`;
    justificativa += ` | Valor solicitado: R$ ${valorConcessao.toFixed(2)}.`;

    return {
        pontuacao_risco: pontuacao,
        status_elegibilidade: status,
        justificativa_algoritmo: justificativa,
    };
}

export const analiseService = {
    calcularElegibilidade
};