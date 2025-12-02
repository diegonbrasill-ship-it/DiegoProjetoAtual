// frontend/src/hooks/useRequerimentoBE.ts

import { useState, useCallback, useEffect, useMemo } from "react";
import { useForm, SubmitHandler, UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

// Importações de Tipos e Schema Centralizados
import { 
    CasoBuscaRapida, 
    CasoBuscaCompletaRuntime,
    InstrumentalDetalheTypeLocal, 
    RequerimentoBEFormValues, 
    requerimentoBESchema,
    ResultadoAnalise,
    InstrumentalPayload 
} from "../types/instrumental";

// Importações de Serviços e Contextos
import { AnexoLocal } from '@/components/Cras/UploadAnexosBE'; 
import { 
    createInstrumental, 
    uploadAnexoParaCaso, 
    fetchAnaliseElegibilidade, 
    AnalisePayload, 
    fetchDetalheInstrumental,
    updateInstrumental,
    // 🛑 ADIÇÃO CRÍTICA: Importação da função de mitigação de 401
    setPostTokenGracePeriod
} from '../services/api'; 
// 🛑 CORRIGIDO: Retornando ao caminho original (ou mais provável) do contexto
import { useAuth } from "@/contexts/AuthContext"; 

// CONSTANTES E UTILS REUSADOS
const PARECER_SOCIAL_BE_TYPE = 'Parecer Social BE'; 
const BASE_LEGAL_BE = "Lei Federal nº 8.724/93 e Resolução CMAS nº 015/2019.";

const useDebounce = (value: any, delay: number) => {
    const [debouncedValue, setDebouncedValue] = useState(value);
    useEffect(() => {
        const handler = setTimeout(() => {
            setDebouncedValue(value);
        }, delay);
        return () => { clearTimeout(handler); };
    }, [value, delay]);
    return debouncedValue;
};


// 🛑 Definindo DEFAULT VALUES em uma constante separada (Correção de tipagem RHF)
const DEFAULT_VALUES: RequerimentoBEFormValues = {
    rendaTotal: 0, 
    membrosFamilia: 1, 
    valor_concessao: 0,
    requerente_nome: '',
    dn: '', 
    endereco_completo: '',
    relato_caso_conteudo: '',
    parecer_social_conteudo: '',
    parecer_status: "EM_ANDAMENTO",
    data_solicitacao: new Date().toISOString().split('T')[0],
    rg: '', cpf: '', nis: '', telefone: '', bairro: '', ponto_referencia: '',
    agencia_bancaria: '', conta_bancaria: '',
    caso_id: null, 
    familia_possui_cadastro: false,
    observacao_requerente: '',
    auxilio_natalidade: { kit_enxoval: false, pecunia_custo_enxoval: false }, 
    auxilio_vulnerabilidade: { ajuda_de_custo: false, itens_necessidades_basicas: false, aluguel_social: false, documentacao_civil: false, itens_uso_cotidiano: false },
    auxilio_calamidade: { beneficios_materiais: false },
};

// =======================================================================
// 📌 CUSTOM HOOK: LÓGICA DE DOMÍNIO
// =======================================================================

interface UseRequerimentoBEReturn {
    methods: UseFormReturn<RequerimentoBEFormValues, any>; 
    isEditMode: boolean;
    isLoadingData: boolean;
    isSubmitting: boolean;
    isAnaliseLoading: boolean;
    resultadoAnalise: ResultadoAnalise | null;
    parecerStatus: string;
    casoId: number | null | undefined;
    handleFilesChange: (files: AnexoLocal[]) => void;
    handleCaseSelected: (caso: CasoBuscaRapida | null) => void;
    handleAnaliseManual: () => void;
    handleClearForm: () => void;
    onSubmit: SubmitHandler<RequerimentoBEFormValues>;
    anexosParaUpload: AnexoLocal[];
}

export const useRequerimentoBE = (): UseRequerimentoBEReturn => {
    const { id: instrumentalId } = useParams<{ id: string }>(); 
    const isEditMode = !!instrumentalId;
    const { unitName } = useParams<{ unitName: string }>(); 
    const navigate = useNavigate();
    const { user } = useAuth();

    // ESTADOS
    const [isLoadingData, setIsLoadingData] = useState(isEditMode); 
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [prontuarioSelecionado, setProntuarioSelecionado] = useState<CasoBuscaRapida | null>(null);
    const [lockedByLookup, setLockedByLookup] = useState(false); 
    const [anexosParaUpload, setAnexosParaUpload] = useState<AnexoLocal[]>([]);
    const [resultadoAnalise, setResultadoAnalise] = useState<ResultadoAnalise | null>(null);
    const [isAnaliseLoading, setIsAnaliseLoading] = useState(false);

    // REACT HOOK FORM METHODS
    const methods = useForm<RequerimentoBEFormValues>({
        resolver: zodResolver(requerimentoBESchema) as any, 
        defaultValues: DEFAULT_VALUES, 
    });

    const { watch, setValue, reset } = methods;
    const parecerStatus = watch('parecer_status');
    const casoId = watch('caso_id'); 
    const dadosObservados = watch(['rendaTotal', 'membrosFamilia', 'valor_concessao', 'auxilio_natalidade', 'auxilio_vulnerabilidade', 'auxilio_calamidade', 'familia_possui_cadastro']);
    const debouncedDados = useDebounce(dadosObservados, 500);

    // UTILS
    const handleFilesChange = useCallback((files: AnexoLocal[]) => {
        setAnexosParaUpload(files);
    }, []);
    
    const normalizeStatus = (raw?: string | null): string => {
        if (!raw) return "";
        const noDiacritics = raw?.normalize?.("NFD").replace(/\p{Diacritic}/gu, "") ?? raw;
        return String(noDiacritics).trim().toUpperCase();
    };

    // LÓGICA DE ANÁLISE (Mantida)
    const executarAnalise = useCallback(async (dados: typeof dadosObservados) => {
        const [rendaTotal, membrosFamilia, valorConcessao, auxNatalidade, auxVulnerabilidade, auxCalamidade, familiaPossuiCadastro] = dados as any;
        
        if (Number(membrosFamilia) === 0 || Number(rendaTotal) <= 0 || Number(valorConcessao) <= 0) { 
            toast.warn("Preencha Renda, Membros (> 0) e Valor de Concessão (> 0) para a análise.");
            setResultadoAnalise(null);
            setIsAnaliseLoading(false);
            return;
        }

        setIsAnaliseLoading(true);
        try {
            const payload: AnalisePayload = {
                rendaTotal: Number(rendaTotal), membrosFamilia: Number(membrosFamilia), valorConcessao: Number(valorConcessao),
                dadosConcessaoJsonb: {
                    rendaTotal: Number(rendaTotal), membrosFamilia: Number(membrosFamilia), familia_possui_cadastro: Boolean(familiaPossuiCadastro),
                    auxilios_solicitados: { natalidade: auxNatalidade, vulnerabilidade: auxVulnerabilidade, calamidade: auxCalamidade },
                } as any, 
            };

            const resultado = await fetchAnaliseElegibilidade(payload);
            setResultadoAnalise(resultado);
            const normalized = normalizeStatus(resultado?.status_elegibilidade);
            
            if (normalized === 'ELEGIVEL') {
                const parecerSugerido = `Análise Algorítmica (ELEGÍVEL): ${resultado.justificativa_algoritmo}. Opina-se pela concessão na ${BASE_LEGAL_BE}.`;
                setValue('parecer_social_conteudo', parecerSugerido, { shouldValidate: true, shouldDirty: true });
                setValue('parecer_status', 'DEFERIDO', { shouldValidate: true, shouldDirty: true });
            } else if (normalized === 'INADEQUADO') {
                setValue('parecer_status', 'INDEFERIDO', { shouldValidate: true, shouldDirty: true });
            } else if (normalized === 'ALERTA') {
                toast.info("Sugestão de Alerta recebida. Revise o parecer manualmente.");
            }

        } catch (err) {
            console.error("Falha na análise algorítmica:", err); 
            toast.error("Ocorreu um erro ao conectar com o serviço de análise. Verifique o servidor.");
            setResultadoAnalise(null);
        } finally {
            setIsAnaliseLoading(false);
        }
    }, [setValue]);

    const handleAnaliseManual = useCallback(() => {
        executarAnalise(debouncedDados);
    }, [executarAnalise, debouncedDados]);

    // 📌 CORREÇÃO DE VINCULAÇÃO E PRÉ-PREENCHIMENTO (Mapeamento Robusto)
    const handleCaseSelected = useCallback((caso: CasoBuscaRapida | null) => {
        setProntuarioSelecionado(caso);
        const casoCompleto = caso as CasoBuscaCompletaRuntime | null;
        
        if (casoCompleto) {
            // 🚨 CORREÇÃO V.44: Garante que o ID do caso seja convertido para NUMBER ou NULL para evitar erro de validação de Schema.
            // O caso.id pode vir da busca como string, mas o RHF/ZOD/Backend esperam number/null.
            const numericCaseId = casoCompleto.id ? Number(casoCompleto.id) : null; 
            setValue('caso_id', numericCaseId, { shouldValidate: true, shouldDirty: true });
            
            //DADOS DE IDENTIFICAÇÃO
            setValue('requerente_nome', casoCompleto.nome || '', { shouldValidate: true, shouldDirty: true });
            // 🛑 CORREÇÃO RG/NIS/CPF: Pré-preenche, mas permite edição no componente de UI
            setValue('nis', casoCompleto.nis || '', { shouldValidate: true, shouldDirty: true }); 
            setValue('rg', casoCompleto.rg || '', { shouldValidate: true, shouldDirty: true }); 
            // 🛑 Deve vir do casoCompleto, mas não está presente no CaseBuscaRapida. Assumindo que virá do servidor.
            setValue('cpf', casoCompleto.cpf || '', { shouldValidate: true, shouldDirty: true });

            // Data de Nascimento (DN) - Tenta 'dn', 'dataNascimento' ou 'data_nascimento'
            const dataNascimento = casoCompleto.dn 
                ?? casoCompleto.dataNascimento 
                ?? casoCompleto.data_nascimento;
            
            // 🛑 CORREÇÃO DN: Garante que a data seja uma string válida (YYYY-MM-DD) ou usa o default (que agora é '')
            const dnValue = dataNascimento && typeof dataNascimento === 'string' 
                            ? dataNascimento.split('T')[0] // Garante que seja apenas a parte da data
                            : DEFAULT_VALUES.dn; // Usa ''

            setValue('dn', dnValue, { shouldValidate: true, shouldDirty: true });
            
            // Telefone - Tenta 'telefone' ou 'contatoPrincipal'
            const telefone = casoCompleto.telefone 
                ?? casoCompleto.contatoPrincipal 
                ?? '';
            setValue('telefone', telefone, { shouldValidate: true, shouldDirty: true });

            // 2. DADOS DE ENDEREÇO (Mapeamento Robusto)
            // Endereço Completo - Tenta 'endereco', 'logradouro' ou 'enderecoCompleto'
            const enderecoCompleto = casoCompleto.endereco 
                ?? casoCompleto.logradouro 
                ?? casoCompleto.enderecoCompleto 
                ?? '';
            setValue('endereco_completo', enderecoCompleto, { shouldValidate: true, shouldDirty: true });

            // Bairro
            setValue('bairro', casoCompleto.bairro ?? '', { shouldValidate: true, shouldDirty: true });
            
            // Ponto de Referência
            const pontoReferencia = casoCompleto.ponto_referencia 
                ?? casoCompleto.pontoReferencia 
                ?? '';
            setValue('ponto_referencia', pontoReferencia, { shouldValidate: true, shouldDirty: true });

            // 3. PRÉ-PREENCHIMENTO INTELIGENTE
            const nomeRequerente = casoCompleto.nome || 'o requerente/a requerente';
            const enderecoRequerente = enderecoCompleto || 'endereço não cadastrado';

            const relatoSugerido = `Atendimento realizado com ${nomeRequerente}, residente no ${enderecoRequerente}. O prontuário indica situação de vulnerabilidade temporária, sendo necessária a concessão de Benefício Eventual para atenuação do risco social.`;
            const parecerSugerido = `Considerando a análise técnica realizada e a situação de vulnerabilidade comprovada (conforme documentação anexa), o requerimento encontra respaldo na ${BASE_LEGAL_BE}. Opina-se pela concessão do benefício solicitado.`;

            setValue('relato_caso_conteudo', relatoSugerido, { shouldValidate: true });
            setValue('parecer_social_conteudo', parecerSugerido, { shouldValidate: true });

            setLockedByLookup(true); 

        } else {
            // Lógica de limpeza ao desvincular
            reset(DEFAULT_VALUES);
            setLockedByLookup(false);
        }
    }, [setValue, reset]); 

    const handleClearForm = useCallback(() => {
        reset(DEFAULT_VALUES); 
        setProntuarioSelecionado(null);
        setLockedByLookup(false);
        setAnexosParaUpload([]); 
        setResultadoAnalise(null); 
        toast.info("Formulário limpo.");
    }, [reset]); 

    // LÓGICA DE CARREGAMENTO (Mantida)
    useEffect(() => {
        if (!isEditMode) {
            setIsLoadingData(false);
            return;
        }
        
        const loadData = async () => {
            try {
                const data: InstrumentalDetalheTypeLocal = await fetchDetalheInstrumental(instrumentalId!); 
                const jsonbData = data.dados_concessao_jsonb || {};
                
                const formValues: Partial<RequerimentoBEFormValues> = {
                    parecer_status: data.parecer_status as RequerimentoBEFormValues['parecer_status'],
                    valor_concessao: Number(data.valor_concessao) || 0,
                    caso_id: data.caso_id,
                    rendaTotal: Number(jsonbData.rendaTotal) || 0,
                    membrosFamilia: Number(jsonbData.membrosFamilia) || 1,
                    // Mapeamento dos auxílios de volta para o default se não existirem
                    auxilio_natalidade: jsonbData.auxilios_solicitados?.natalidade || DEFAULT_VALUES.auxilio_natalidade,
                    auxilio_vulnerabilidade: jsonbData.auxilios_solicitados?.vulnerabilidade || DEFAULT_VALUES.auxilio_vulnerabilidade,
                    auxilio_calamidade: jsonbData.auxilios_solicitados?.calamidade || DEFAULT_VALUES.auxilio_calamidade,
                    
                    // 🛑 REPLICAÇÃO DE DADOS PARA EDIÇÃO 🛑
                    requerente_nome: jsonbData.requerente_nome || '',
                    dn: jsonbData.dn && typeof jsonbData.dn === 'string' ? jsonbData.dn.split('T')[0] : DEFAULT_VALUES.dn,
                    rg: jsonbData.rg || '', cpf: jsonbData.cpf || '', nis: jsonbData.nis || '', 
                    telefone: jsonbData.telefone || '', bairro: jsonbData.bairro || '', 
                    endereco_completo: jsonbData.endereco || '', 
                    ponto_referencia: jsonbData.ponto_referencia || '',
                    
                    data_solicitacao: jsonbData.data_solicitacao || DEFAULT_VALUES.data_solicitacao,
                    familia_possui_cadastro: jsonbData.familia_possui_cadastro || false,
                    agencia_bancaria: jsonbData.agencia || '',
                    conta_bancaria: jsonbData.conta || '',
                    observacao_requerente: jsonbData.observacao_requerente || '',
                    relato_caso_conteudo: jsonbData.relato_caso_conteudo || '',
                    parecer_social_conteudo: jsonbData.parecer_social_conteudo || '',
                    
                };
                
                reset(formValues as RequerimentoBEFormValues); 
                setIsLoadingData(false);
                toast.success(`Documento #${instrumentalId} carregado para edição.`);
            } catch (err) {
                console.error("Erro ao carregar dados para edição:", err); 
                toast.error("Falha ao carregar o documento. Verifique permissões.");
                setIsLoadingData(false);
                navigate(`/cras/${unitName}/instrumentais`); 
            }
        };

        loadData();
    }, [isEditMode, instrumentalId, reset, navigate, unitName]);

    // LÓGICA DE SUBMISSÃO (CORRIGIDA: Persistência e Tratamento de Erro)
    const onSubmit: SubmitHandler<RequerimentoBEFormValues> = useCallback(async (data) => {
        
        const unitIdToUse = user?.unit_id;
        
        if (!unitIdToUse && !user?.roles.includes('gestor')) { // 🚨 VERIFICAÇÃO ADICIONAL DE GESTOR
            toast.error("Unidade de lotação ausente. Não é possível salvar o requerimento.");
            setIsSubmitting(false); // Garante que o estado de loading não trave
            return;
        }

        setIsSubmitting(true);
        let targetId: string | number | undefined = instrumentalId; 
        
        // 🛑 PONTO CRÍTICO DE MITIGAÇÃO: Ativar o período de carência ANTES do POST
        if (!isEditMode) {
            setPostTokenGracePeriod(true); 
            console.log("Ativado Grace Period 401 antes do POST de criação.");
        }
        
        try {
            
            const dadosConcessaoJsonb = {
                requerente_nome: data.requerente_nome,
                dn: data.dn, rg: data.rg || null, cpf: data.cpf || null, nis: data.nis || null, telefone: data.telefone || null,
                endereco: data.endereco_completo, 
                bairro: data.bairro || null, ponto_referencia: data.ponto_referencia || null,
                familia_possui_cadastro: data.familia_possui_cadastro,
                data_solicitacao: data.data_solicitacao,
                rendaTotal: data.rendaTotal,
                membrosFamilia: data.membrosFamilia,
                auxilios_solicitados: {
                    natalidade: data.auxilio_natalidade,
                    vulnerabilidade: data.auxilio_vulnerabilidade,
                    calamidade: data.auxilio_calamidade,
                },
                agencia: data.agencia_bancaria ? data.agencia_bancaria.trim() : null,
                conta: data.conta_bancaria ? data.conta_bancaria.trim() : null,
                observacao_requerente: data.observacao_requerente || null,
                relato_caso_conteudo: data.relato_caso_conteudo,
                parecer_social_conteudo: data.parecer_social_conteudo,
            };

            const conteudoCompleto = `
                --- REQUERIMENTO ---\n
                Nome: ${data.requerente_nome}\n
                Endereço: ${data.endereco_completo}, Bairro: ${data.bairro || 'N/A'}\n
                Renda Total: R$ ${data.rendaTotal.toFixed(2)} | Membros: ${data.membrosFamilia}\n
                ----------------------------------------\n
                --- RELATO DO CASO ---\n
                ${data.relato_caso_conteudo}\n
                ----------------------------------------\n
                --- PARECER SOCIAL/ANÁLISE TÉCNICA ---\n
                ${data.parecer_social_conteudo}\n
                ----------------------------------------\n
                DECISÃO FINAL: ${data.parecer_status} | VALOR: R$ ${data.valor_concessao.toFixed(2)}
            `;

            const servidorIdToUse = user?.id || null; // Deve ser um number ou null

            // Se o servidor ID for nulo (usuário não logado), falha antes de submeter.
            if (servidorIdToUse === null) {
            toast.error("ID do Servidor ausente. Faça login novamente.");
            setIsSubmitting(false);
            return;
            }
            
            const payload: InstrumentalPayload = { 
            caso_id: data.caso_id,
            // 🚨 CORREÇÃO V.51: INCLUI O ID DO SERVIDOR NO PAYLOAD
            servidor_id: servidorIdToUse, // <-- ADICIONADO
            tipo_instrumental: PARECER_SOCIAL_BE_TYPE, 
            assunto: `Requerimento BE: ${data.requerente_nome}`,
            conteudo: conteudoCompleto,
                parecer_status: data.parecer_status,
                unit_id: unitIdToUse, // Passado para o backend que decide se deve ser NULL (V.41)
                valor_concessao: data.valor_concessao, 
                dados_concessao_jsonb: dadosConcessaoJsonb,
            } as InstrumentalPayload;
            
            // 🛑 ROTA CONDICIONAL: Criação (POST) ou Edição (PATCH)
            if (isEditMode && targetId) {
                // Lógica de PATCH (Edição)
                toast.info(`Atualizando documento #${targetId}...`);
                // Substituindo o timeout pela chamada real
                await updateInstrumental(String(targetId), payload); 
            } else {
                // Lógica de POST (Criação)
                const instrumentalCriado = await createInstrumental(payload); 
                targetId = instrumentalCriado.id;
            }
            
            // Sucesso e Upload (Mantido)
            toast.success(`✅ Requerimento e Parecer BE ${isEditMode ? 'atualizados' : 'registrados'} com sucesso!`);
            
            // 🛑 LÓGICA DE UPLOAD DE ANEXOS (Completa)
            if (anexosParaUpload.length > 0 && data.caso_id) {
                // ... (lógica de upload inalterada)
                try {
                    const formData = new FormData();
                    let filesCount = 0;
                    anexosParaUpload.forEach((anexo, index) => {
                        formData.append(`file-${index}`, anexo.file);
                        formData.append(`categoria-${index}`, anexo.categoria);
                        filesCount++;
                    });
                    formData.append('totalFiles', String(filesCount));
                    
                    await uploadAnexoParaCaso(data.caso_id, formData);
                    toast.success(`✅ ${filesCount} anexo(s) enviado(s) e vinculado(s) ao Prontuário.`);

                } catch (uploadError) {
                    console.error("Falha no upload de anexos:", uploadError);
                    toast.warn("⚠️ Requerimento salvo, mas houve falha no upload dos anexos. Tente novamente mais tarde.");
                }
            }

            // 🛑 CORREÇÃO CRÍTICA DO LOGOUT: Usando window.location.replace para forçar recarga
            const targetIdString = String(targetId);
            const targetUrl = `/cras/${unitName}/instrumentais/${targetIdString}`;
            
            // Pausa breve para o toast aparecer (50ms é geralmente o suficiente)
            // antes que o window.location.replace force o navegador a abortar/mudar o contexto de execução.
            await new Promise(resolve => setTimeout(resolve, 50)); 
            
            // Redirecionamento forçado para a tela de consulta
            window.location.replace(
                `/cras/${unitName}/instrumentais/consulta`
            );

        } catch (error: any) {
            
            // 🛑 CAPTURA DE ERRO ROBUSTA: Expondo a mensagem de erro da API.
            console.error("Erro ao salvar requerimento BE:", error);
            
            // 🛑 LÓGICA DE MITIGAÇÃO DE ERRO: Se for o erro de Carência, ignoramos o toast de falha.
            if (error.message === 'POST_TOKEN_RACE_CONDITION_MITIGATED') {
                console.warn("Erro de token 401 interceptado pelo Grace Period. Assumindo sucesso/redirecionamento.");
            } else {
                const errorMessage = error.message.includes("401") 
                    ? "Sessão expirada. Faça login novamente." 
                    : (error.message || "Falha desconhecida na submissão.");
                
                toast.error(`❌ Falha na Submissão: ${errorMessage}`);
            }
            
        } finally {
            // 🛑 PONTO CRÍTICO DE MITIGAÇÃO: Desativar o Grace Period também no Finally em caso de falha.
            setPostTokenGracePeriod(false); 
            setIsSubmitting(false);
        }
    }, [isEditMode, instrumentalId, unitName, user?.unit_id, anexosParaUpload, user?.roles]); 

    return {
        methods,
        isEditMode,
        isLoadingData,
        isSubmitting,
        isAnaliseLoading,
        resultadoAnalise,
        parecerStatus,
        casoId,
        handleFilesChange,
        handleCaseSelected,
        handleAnaliseManual,
        handleClearForm,
        onSubmit,
        anexosParaUpload,
    };
};