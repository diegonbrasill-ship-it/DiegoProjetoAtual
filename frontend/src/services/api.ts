// frontend/src/services/api.ts 

import { 
    CasoBuscaRapida as CasoBuscaRapidaType, 
    InstrumentalDetalheTypeLocal,
    RequerimentoBEFormValues,
    ResultadoAnalise, 
} from '../types/instrumental';

const API_BASE_URL = "http://localhost:4000";
const CRAS_BASE_URL = '/api/cras'; 

// -------------------------------------------------------------------
// 🚨 V.108: FUNÇÃO DE PARSING NUMÉRICO ROBUSTO (Resolve R$ 0,00)
// -------------------------------------------------------------------
const parseSafeFloat = (value: any): number => {
    if (value === null || value === undefined) return 0;
    const strValue = String(value);
    // 🛑 V.108: CRUCIAL: Substitui a VÍRGULA por PONTO antes do parse
    const normalized = strValue.trim().replace(",", "."); 
    const parsed = parseFloat(normalized);
    return isNaN(parsed) ? 0 : parsed;
};


// -------------------------------------------------------------------
// --- TIPOS DE DADOS E INTERFACES BASE ---
// ... (Interfaces mantidas, excluídas por brevidade) ...
// -------------------------------------------------------------------
export interface FiltrosBase {
    mes?: string;
    tecRef?: string;
    bairro?: string;
    unidades?: string; 
    isFiltroTotal?: boolean; 
}

type LoginResponse = { 
    message: string; 
    token: string; 
    user: { 
        id: number; 
        username: string; 
        roles: string[]; 
        nome_completo: string; 
        cargo: string; 
        is_active: boolean; 
        unit_id: number; 
    }; 
};
type ChartData = { name: string; value: number; };

export interface Anexo {
    id: number;
    nomeOriginal: string;
    tamanhoArquivo?: number; 
    dataUpload: string;
    descricao?: string; 
    uploadedBy?: string;
}

export interface User {
    id: number;
    username: string;
    roles: string[];
    nome_completo: string;
    cargo: string;
    is_active: boolean;
    unit_id: number | null; 
}

export interface InstrumentalPayload {
    caso_id: number | null; 
    tipo_instrumental: string | null;
    assunto: string | null;
    conteudo: string;
    parecer_status: string;
    unit_id: number;
    valor_concessao?: number; 
    dados_concessao_jsonb?: any; 
}

export interface Instrumental {
    id: number;
    unit_id: number;
    caso_id: number | null; 
    servidor_id: number;
    tipo_instrumental: string;
    assunto: string | null;
    conteudo: string;
    parecer_status: string;
}

export interface Memorando {
    id: number;
    numero_memorando: string;
    data_emissao: string;
    data_recebimento_setor: string | null;
    servidor_emissor_nome: string; 
    status: string;
    total_pareceres?: number | string; 
}

export interface GerarMemorandoPayload {
    numero_memorando: string;
    data_emissao: string;
}

export interface ParecerPendente {
    id: number;
    data_atendimento: string;
    assunto: string;
    servidor_nome: string;
    valor_concessao: number; 
    requerente_nome: string; 
}

export interface ParecerVinculado extends ParecerPendente {
    parecer_status: string;
    beneficio_solicitado_nome: string; 
}

export interface InstrumentalListado extends Instrumental {
    data_instrumental: string;
    servidor_nome: string; 
}

export type InstrumentalDetalheType = InstrumentalDetalheTypeLocal;

export interface HistoricoEvento {
    id: number;
    fase: 'REQUERIMENTO' | 'ANALISE' | 'LOTE' | 'PAGAMENTO' | 'RECEBIDO_SETOR' | 'INDEFERIMENTO'; 
    data_acao: string;
    responsavel_nome: string;
    detalhes?: string;
    is_current: boolean; 
}

export interface HistoricoCaso {
    id: number;
    caso_id: number;
    data_instrumental: string;
    tipo_instrumental: string;
    parecer_status: string;
    servidor_nome: string;
}

// 🚨 CORREÇÃO V.114: Interface SugestaoLote atualizada
export interface SugestaoLote {
    tipo_instrumental: string;
    total_processos: number;
    total_valor: number;
    servidor_id: number;
    servidor_nome: string;
    
    // 🛑 Adicionando campos necessários para o PainelSugestaoLotes.tsx
    key: string; 
    tipo_beneficio: string;
}

export type CasoBuscaRapida = CasoBuscaRapidaType; 


// -------------------------------------------------------------------
// 🛑 NOVAS INTERFACES P/ SUGESTÃO DE ELEGIBILIDADE (IA/ALGORITMO) 🛑
// -------------------------------------------------------------------

export interface AnalisePayload {
    dadosConcessaoJsonb: RequerimentoBEFormValues; 
    valorConcessao: number;
    rendaTotal: number; 
    membrosFamilia: number; 
}
// ... (Restante das interfaces mantidas) ...

export type MseTipo = 'LA' | 'PSC' | 'LA + PSC';
export type MseSituacao = 'CUMPRIMENTO' | 'DESCUMPRIMENTO';

export interface MseRegistroBody {
    nome_adolescente: string; data_nascimento: string; responsavel?: string; endereco?: string; contato?: string; nis?: string;
    mse_tipo: MseTipo; mse_data_inicio: string; mse_duracao_meses: number; situacao: MseSituacao;
    local_descumprimento?: string; pia_data_elaboracao?: string; pia_status?: string;
}

export interface MseRegistroResumido {
    id: number; nome_adolescente: string; data_nascimento: string; idade_atual: number; mse_tipo: MseTipo; 
    mse_data_inicio: string; situacao: MseSituacao; registrado_por: string; mse_data_final?: string;
}

export interface MseKpis { 
    total_medidas: string;
    total_cumprimento: string;
    total_descumprimento: string;
    "expirando_em_60_dias": string; 
}

export interface MseApiResponse { 
    registros: MseRegistroResumido[];
    kpis: MseKpis;
}


export interface DashboardApiDataType { 
    indicadores: {
        totalAtendimentos: number; novosNoMes: number; inseridosPAEFI: number; reincidentes: number;
        recebemBolsaFamilia: number; recebemBPC: number; violenciaConfirmada: number; notificadosSINAN: number;
        contextoFamiliar: { dependenciaFinanceira: number; vitimaPCD: number; membroCarcerario: number; membroSocioeducacao: number; };
    };
    principais: { moradiaPrincipal: string; escolaridadePrincipal: string; violenciaPrincipal: string; localPrincipal: string; };
    graficos: { tiposViolacao: ChartData[]; casosPorBairro: ChartData[]; casosPorSexo: ChartData[]; encaminhamentosTop5: ChartData[]; canalDenuncia: ChartData[]; casosPorCor: ChartData[]; casosPorFaixaEtaria: ChartData[]; };
}
export interface ApiResponse { 
    dados: DashboardApiDataType;
    opcoesFiltro: { meses: string[]; tecnicos: string[]; bairros: string[]; };
}

export interface FiltrosCasos extends FiltrosBase { 
    filtro?: string; 
    valor?: string; 
    status?: string;
    origem?: 'vigilancia' | 'dashboard' | 'consulta' | 'cras';
}

export interface DemandaResumida {
    id: number; tipo_documento: string; instituicao_origem: string; data_recebimento: string; status: string;
}

export interface CasoDetalhado {
    id: number; nome: string; dataCad: string; tecRef: string; status: string;
    [key: string]: any; 
    demandasVinculadas: DemandaResumida[];
    unit_id: number; 
}
export interface Demanda {
    id: number; tipo_documento: string; instituicao_origem: string; data_recebimento: string; prazo_resposta?: string; 
    status: string; nome_caso?: string; caso_id?: number; tecnico_designado: string; registrado_por: string;
}

export interface DemandaDetalhada extends Demanda {
    numero_documento?: string; assunto?: string; caso_associado_id?: number; tecnico_designado_id: number; 
    registrado_por_id: number; created_at: string; anexos: Anexo[];
}

export interface CasoListagem {
    id: number;
    dataCad: string;
    tecRef: string;
    nome: string;
    status: string;
    unit_id: number;
    bairro: string;
}


// -------------------------------------------------------------------
// 📌 FUNÇÃO MESTRE: fetchWithAuth
// -------------------------------------------------------------------

// 🛑 INÍCIO DA MITIGAÇÃO DE LOGOUT FORÇADO 🛑

/**
 * Variável de controle de estabilidade:
 * Indica que um POST que gera novo token (como a submissão BE) acabou de ocorrer,
 * ativando um período de carência para erros 401.
 */
let isPostTokenGenerationInProgress = false;

/**
 * Altera o estado de carência de 401.
 * Utilizado por hooks como useRequerimentoBE.ts antes e depois do POST.
 * @param state Novo estado (true para ativar o período de carência).
 */
export const setPostTokenGracePeriod = (state: boolean) => {
    isPostTokenGenerationInProgress = state;
    if (state) {
        // Define um timeout de segurança para resetar a flag, caso o hook falhe em limpar.
        // 5 segundos é um tempo seguro para a maioria dos redirecionamentos/recarregamentos.
        setTimeout(() => {
            isPostTokenGenerationInProgress = false;
            console.warn("Aviso: Período de carência de 401 resetado via timeout de segurança.");
        }, 5000); 
    }
};

async function fetchWithAuth(endpoint: string, options: RequestInit = {}) {
    const token = localStorage.getItem('token');
    
    if (!token) throw new Error('UNAUTHORIZED_SESSION_EXPIRED'); 
    
    const headers = new Headers(options.headers || {});
    headers.set('Authorization', `Bearer ${token}`);
    
    if (!(options.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
    }
    
    const response = await fetch(`${API_BASE_URL}${endpoint}`, { ...options, headers });
    
    // -------------------------------------------------------------------
    // 🛑 PONTO CRÍTICO: SALVAR NOVO TOKEN ANTES DO TRATAMENTO DE ERRO (200/201)
    // -------------------------------------------------------------------
    const newToken = response.headers.get('Authorization');
    if (newToken && newToken.startsWith('Bearer ')) {
        const actualToken = newToken.replace('Bearer ', '');
        localStorage.setItem('token', actualToken); // Sobrescreve o token antigo
        console.log("Token de sessão atualizado via header de resposta.");
    }


    if (!response.ok) {
        
        if (response.status === 401) {
            
            // 🛑 Lógica de Mitigação: (MANTIDA)
            if (isPostTokenGenerationInProgress) {
                console.warn(`401 ignorado: Período de carência ativo após submissão de token. Requisição: ${endpoint}`);
                throw new Error('POST_TOKEN_RACE_CONDITION_MITIGATED');
            }
            // Se a flag não estiver ativa, é um 401 genuíno e deve disparar o logout.
            throw new Error('UNAUTHORIZED_SESSION_EXPIRED'); 
        }
        if (response.status === 403) {
            throw new Error('FORBIDDEN_PERMISSION_DENIED'); 
        }
        
        const contentType = response.headers.get('content-type');
        let errorData;

        if (contentType && contentType.includes('application/json')) {
            try {
                errorData = await response.json();
            } catch (e) {
                errorData = { message: `Erro ${response.status}: Falha de comunicação/JSON vazio.` };
            }
        } else {
            errorData = { message: `Erro ${response.status}: ${response.statusText}` };
        }
        
        throw new Error(errorData.message || 'Ocorreu um erro na requisição');
    }
    
    // -------------------------------------------------------------------
    // SE CHEGAR AQUI, A RESPOSTA É OK (2XX)
    // -------------------------------------------------------------------
    const contentType = response.headers.get('content-type');
    if (contentType && (contentType.includes('application/pdf') || contentType.includes('application/octet-stream'))) {
        return response;
    }
    return response.json();
}
// 🛑 FIM DA MITIGAÇÃO DE LOGOUT FORÇADO 🛑

// 🟢 Função auxiliar para adicionar parâmetros de filtro
const appendFiltros = (filters?: FiltrosBase): string => {
    const params = new URLSearchParams();
    if (filters) {
        Object.entries(filters).forEach(([key, value]) => {
            if (value !== null && value !== undefined && value !== '') {
                params.append(key, String(value));
            }
        });
    }
    return `?${params.toString()}`;
};


// -------------------------------------------------------------------
// --- FUNÇÕES DA API (MÓDULOS) ---
// -------------------------------------------------------------------

// AUTENTICAÇÃO
export async function login(username: string, password: string): Promise<LoginResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Erro de autenticação');
    // NOTE: A função login salva o token diretamente na resposta JSON,
    // mas a lógica de refresh deve estar no fetchWithAuth para todas as rotas.
    return data;
}

// CASOS 
export const createCase = (casoData: any) => fetchWithAuth(`/api/casos`, { method: 'POST', body: JSON.stringify(casoData) });
export const updateCase = (id: number | string, casoData: any) => fetchWithAuth(`/api/casos/${id}`, { method: 'PUT', body: JSON.stringify(casoData) });
export const updateCasoStatus = (casoId: string | number, status: string) => fetchWithAuth(`/api/casos/${casoId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
export const deleteCaso = (casoId: string | number) => fetchWithAuth(`/api/casos/${casoId}`, { method: 'DELETE' });
export const getCasoById = (id: string): Promise<CasoDetalhado> => fetchWithAuth(`/api/casos/${id}`);

// 🟢 Busca Rápida de Casos (para o CaseLookup)
// 🛑 CORREÇÃO FINAL: Tipagem ajustada para retornar um Array
export const searchCasosBuscaRapida = (searchTerm: string): Promise<CasoBuscaRapida[]> => {
    const params = new URLSearchParams({ q: searchTerm });
    return fetchWithAuth(`/api/casos/busca-rapida?${params.toString()}`);
};


// 🛑 Listagem CRAS (MÓDULO CRAS)
export const listCrasCases = (filters?: { unitId?: string }): Promise<CasoListagem[]> => {
    const params = filters?.unitId ? `?unitId=${filters.unitId}` : '';
    return fetchWithAuth(`${CRAS_BASE_URL}/casos${params}`);
};

// 🛑 CRIAÇÃO E LISTAGEM DE INSTRUMENTAIS (MÓDULO INSTRUMENTAIS)
export const createInstrumental = (data: InstrumentalPayload): Promise<Instrumental> => 
    fetchWithAuth(`/api/instrumentais`, { method: 'POST', body: JSON.stringify(data) });

export const listInstrumentais = (filters?: { unitId?: string }): Promise<InstrumentalListado[]> => 
    fetchWithAuth(`/api/instrumentais`);

// 🟢 Busca o detalhe completo de um instrumental
// 🚨 V.74: Rota correta para o detalhe. O erro estava no componente/hook que chamava /historico.
export const fetchDetalheInstrumental = (id: string): Promise<InstrumentalDetalheType> => 
    fetchWithAuth(`/api/instrumentais/${id}`);
    
// 🛑 Adicionando a rota de Edição/Patch para o Instrumental
export const updateInstrumental = (id: string, data: Partial<InstrumentalPayload>) =>
    fetchWithAuth(`/api/instrumentais/${id}`, { method: 'PATCH', body: JSON.stringify(data) });


// 🟢 Busca o Histórico Real para a Timeline 🟢
export const fetchProcessoHistorico = (instrumentalId: string): Promise<HistoricoEvento[]> => 
    fetchWithAuth(`/api/instrumentais/${instrumentalId}/historico`);

// 🟢 Busca Pareceres Antigos do Mesmo Caso (para Comparação) 🟢
export const fetchHistoricoCaso = (casoId: string): Promise<HistoricoCaso[]> => 
    fetchWithAuth(`/api/instrumentais/historico-caso/${casoId}`)
        .then((historico: any[]) => historico.map(h => ({
            ...h,
            valor_concessao: parseSafeFloat(h.valor_concessao) // 🚨 V.108: Conversão segura
        })) as HistoricoCaso[]);


// 🛑 FUNÇÕES GERAIS (BUSCA, ACOMPANHAMENTO, ANEXOS)
export const getCasosFiltrados = (filters?: FiltrosCasos) => {
    let endpoint = '/api/casos'; 
    if (filters?.origem === 'vigilancia') {
        endpoint = '/api/vigilancia/casos-filtrados'; 
    }

    const paramsString = appendFiltros(filters);
    return fetchWithAuth(`${endpoint}${paramsString}`);
};

export const searchCasosByTerm = (searchTerm: string) => {
    const params = new URLSearchParams({ q: searchTerm });
    return fetchWithAuth(`/api/casos?${params.toString()}`);
};

export const getAcompanhamentos = (casoId: string) => fetchWithAuth(`/api/acompanhamentos/${casoId}`);
export const createAcompanhamento = (casoId: string, texto: string) => fetchWithAuth(`/api/acompanhamentos/${casoId}`, { method: 'POST', body: JSON.stringify({ texto }) });
export const getEncaminhamentos = (casoId: string) => fetchWithAuth(`/api/casos/${casoId}/encaminhamentos`);
export const createEncaminhamento = (data: object) => fetchWithAuth(`/api/encaminhamentos`, { method: 'POST', body: JSON.stringify(data) });
export const updateEncaminhamento = (id: number, data: object) => fetchWithAuth(`/api/encaminhamentos/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const getAnexosByCasoId = (casoId: string) => fetchWithAuth(`/api/anexos/casos/${casoId}`);
export const uploadAnexoParaCaso = (casoId: string | number, formData: FormData) => fetchWithAuth(`/api/anexos/upload/caso/${casoId}`, { method: 'POST', body: formData });
export const uploadAnexoParaDemanda = (demandaId: string | number, formData: FormData) => fetchWithAuth(`/api/anexos/upload/demanda/${demandaId}`, { method: 'POST', body: formData });

export async function downloadAnexo(anexoId: number): Promise<{ blob: Blob, filename: string }> {
    const response = await fetchWithAuth(`/api/anexos/download/${anexoId}`) as Response;
    const disposition = response.headers.get('content-disposition');
    let filename = 'arquivo_anexo';
    if (disposition?.includes('attachment')) {
        const filenameMatch = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(disposition);
        if (filenameMatch?.[1]) {
            filename = filenameMatch[1].replace(/['"]/g, '');
        }
    }
    const blob = await response.blob();
    return { blob, filename };
}

// USUÁRIOS
export const getUsers = () => fetchWithAuth(`/api/users`);
export const createUser = (data: object) => fetchWithAuth(`/api/users`, { method: 'POST', body: JSON.stringify(data) });
export const updateUser = (id: number, data: object) => fetchWithAuth(`/api/users/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const updateUserStatus = (id: number, isActive: boolean) => fetchWithAuth(`/api/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ isActive }) });
export const reassignUserCases = (fromUserId: number, toUserId: number) => fetchWithAuth(`/api/users/reatribuir`, { method: 'POST', body: JSON.stringify({ fromUserId, toUserId }) });

// RELATÓRIOS
export async function generateReport(filters: { startDate: string, endDate: string }): Promise<Blob> {
    const response = await fetchWithAuth(`/api/relatorios/geral`, { method: 'POST', body: JSON.stringify(filters) }) as Response;
    return response.blob();
}

// DASHBOARD
export const getDashboardData = (filters?: FiltrosCasos) => fetchWithAuth(`/api/dashboard${appendFiltros(filters)}`);

// PAINEL DE VIGILÂNCIA
export const getVigilanciaFluxoDemanda = (filters?: FiltrosBase) => fetchWithAuth(`/api/vigilancia/fluxo-demanda${appendFiltros(filters)}`);
export const getVigilanciaSobrecargaEquipe = (filters?: FiltrosBase) => fetchWithAuth(`/api/vigilancia/sobrecarga-equipe${appendFiltros(filters)}`);
export const getVigilanciaIncidenciaBairros = (filters?: FiltrosBase) => fetchWithAuth(`/api/vigilancia/incidencia-bairros${appendFiltros(filters)}`);
export const getVigilanciaFontesAcionamento = (filters?: FiltrosBase) => fetchWithAuth(`/api/vigilancia/fontes-acionamento${appendFiltros(filters)}`);
export const getVigilanciaTaxaReincidencia = (filters?: FiltrosBase) => fetchWithAuth(`/api/vigilancia/taxa-reincidencia${appendFiltros(filters)}`);
export const getVigilanciaPerfilViolacoes = (filters?: FiltrosCasos) => fetchWithAuth(`/api/vigilancia/perfil-violacoes${appendFiltros(filters)}`);

// DEMANDAS, MSE
export const getDemandas = (): Promise<Demanda[]> => fetchWithAuth(`/api/demandas`);
export const createDemanda = (demandaData: object) => fetchWithAuth(`/api/demandas`, { method: 'POST', body: JSON.stringify(demandaData) });
export const getDemandaById = (id: string | number): Promise<DemandaDetalhada> => fetchWithAuth(`/api/demandas/${id}`);
export const updateDemandaStatus = (id: string | number, status: string) => fetchWithAuth(`/api/demandas/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });

export const getMseRegistros = (filters?: { q?: string }) => {
    const params = new URLSearchParams();
    if (filters?.q) params.append('q', filters.q);
    return fetchWithAuth(`/api/mse/registros?${params.toString()}`);
}

export const createMseRegistro = (data: MseRegistroBody): Promise<{ message: string; registroId: number }> => {
    try {
        const userData = localStorage.getItem('user');
        let unit_id: number | null = null;
        if (userData) {
            const parsed = JSON.parse(userData);
            if (parsed?.unit_id) unit_id = Number(parsed.unit_id);
        }

        const payload = { ...data, unit_id }; 

        return fetchWithAuth(`/api/mse/registros`, { 
            method: 'POST', 
            body: JSON.stringify(payload),
        });
    } catch (err) {
        throw new Error("Falha ao incluir unidade do usuário na requisição MSE.");
    }
};

export const getMseRegistroById = (id: number): Promise<MseRegistroBody> => 
    fetchWithAuth(`/api/mse/registros/${id}`);


// 🛑 ROTAS DE GESTÃO DE MEMORANDOS (BENEFÍCIOS EVENTUAIS) 🛑

// 1. Geração de Lote (POST /memorandos/gerar-lote)
export const gerarMemorando = (data: GerarMemorandoPayload): Promise<{ message: string, memoId: number }> => 
    fetchWithAuth(`/api/memorandos/gerar-lote`, { method: 'POST', body: JSON.stringify(data) });

// 2. Listagem de Lotes/Memorandos (GET /memorandos)
export const listMemorandos = (): Promise<Memorando[]> => 
    fetchWithAuth(`/api/memorandos`);

// 3. Atualização de Status (PATCH /memorandos/:id/status)
export const updateMemorandoStatus = (id: number, status: string): Promise<{ message: string }> => 
    fetchWithAuth(`/api/memorandos/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });

// 4. Listar Pareceres Pendentes (GET /memorandos/pareceres-pendentes)
export const listPareceresPendentes = (unitId: number): Promise<ParecerPendente[]> => 
    fetchWithAuth(`/api/memorandos/pareceres-pendentes?unitId=${unitId}`);
    
// 5. Listar Pareceres em Lote (GET /memorandos/:id/pareceres)
export const fetchMemoPareceres = (memoId: number): Promise<ParecerVinculado[]> => 
    fetchWithAuth(`/api/memorandos/${memoId}/pareceres`)
        .then((pareceres: any[]) => pareceres.map(p => ({
            ...p,
            valor_concessao: parseSafeFloat(p.valor_concessao) // 🚨 V.108: Conversão segura
        })) as ParecerVinculado[]);

// 🟢 6. Busca Sugestão de Lotes (GET /memorandos/sugestao-lotes) 🟢
export const fetchSugestaoLotes = (unitId: number): Promise<SugestaoLote[]> => 
    fetchWithAuth(`/api/memorandos/sugestao-lotes?unitId=${unitId}`)
        .then((sugestoes: any[]) => sugestoes.map(s => ({
            ...s,
            total_valor: parseSafeFloat(s.total_valor) // 🚨 V.108: Conversão segura
        })) as SugestaoLote[]);

// 🟢 7. Chama o Algoritmo de Elegibilidade 🟢
export const fetchAnaliseElegibilidade = (data: AnalisePayload): Promise<ResultadoAnalise> => {
    
    const payloadParaBackend = {
        dadosRequerimento: {
            ...data.dadosConcessaoJsonb, 
            rendaTotal: data.rendaTotal,
            membrosFamilia: data.membrosFamilia,
        },
        valorConcessao: data.valorConcessao
    };

    return fetchWithAuth(`/api/instrumentais/analise-elegibilidade`, { 
        method: 'POST', 
        body: JSON.stringify(payloadParaBackend) 
    });
};