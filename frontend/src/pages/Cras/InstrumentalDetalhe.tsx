// frontend/src/pages/Cras/InstrumentalDetalhe.tsx 

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify'; 
import { Loader2, FileText, ArrowLeft, User, DollarSign, CheckCircle, Phone, Printer, Pencil } from 'lucide-react'; 

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

// Importações de Lógica
import { TimelineProcesso } from '@/components/Cras/TimelineProcesso'; 
import { AlertaHistoricoCaso } from '@/components/Cras/AlertaHistoricoCaso'; 
import { 
    fetchDetalheInstrumental, 
    fetchProcessoHistorico, 
    fetchHistoricoCaso, 
    HistoricoEvento, 
    HistoricoCaso as HistoricoCasoApi 
} from '../../services/api'; 
import { useAuth } from '@/contexts/AuthContext';


// 🛑 CORREÇÃO: Interface de Estado para Garantir todas as Propriedades Lidas no JSX
interface InstrumentalDetalheType {
    id: number;
    tipo_instrumental: string;
    assunto: string | null;
    conteudo: string; 
    data_instrumental: string;
    parecer_status: string;
    servidor_nome: string; 
    valor_concessao: number | string | null; 
    memo_id: number | null; 
    // Outras propriedades necessárias
    dados_concessao_jsonb: any; 
    caso_id: number | null; // <<< VITAL: ID do Caso vem do Response
}

// 🛑 NOVAS INTERFACES LOCAIS (usando a interface do api.ts) 🛑
type HistoricoEventoLocal = HistoricoEvento;
type HistoricoCasoLocal = HistoricoCasoApi;


// -------------------------------------------------------------------
// 🛠️ FUNÇÃO AUXILIAR: FORMATAR DATA (Robusta)
// -------------------------------------------------------------------
const formatDate = (dateString: string | undefined | null): string => {
    if (!dateString || typeof dateString !== 'string' || dateString.trim() === '') {
        return 'N/A';
    }
    try {
        // Tenta limpar a string para garantir compatibilidade (YYYY-MM-DD)
        const datePart = dateString.split('T')[0];
        const dateObj = new Date(datePart + 'T00:00:00'); // Adiciona T00:00:00 para evitar problemas de fuso horário
        
        // Verifica se a data é válida
        if (isNaN(dateObj.getTime())) {
            return 'Inválida';
        }
        return dateObj.toLocaleDateString('pt-BR');
    } catch (e) {
        return 'Erro';
    }
};

// -------------------------------------------------------------------
// 🛠️ FUNÇÃO AUXILIAR: RENDERIZA OS ITENS DETALHADOS DE AUXÍLIO (Tipagem Corrigida)
// -------------------------------------------------------------------

interface AuxiliosMarcados {
    natalidade?: { kit_enxoval?: boolean, pecunia_custo_enxoval?: boolean };
    vulnerabilidade?: { ajuda_de_custo?: boolean, itens_necessidades_basicas?: boolean, aluguel_social?: boolean, documentacao_civil?: boolean, itens_uso_cotidiano?: boolean };
    calamidade?: { beneficios_materiais?: boolean };
}

const mapAuxiliosMarcados = (auxilios: AuxiliosMarcados) => {
    const itens: { label: string, marcado: boolean }[] = [];

    if (auxilios.natalidade) {
        if (auxilios.natalidade.kit_enxoval) itens.push({ label: "Kit Enxoval", marcado: true });
        if (auxilios.natalidade.pecunia_custo_enxoval) itens.push({ label: "Pecúnia - Custo Enxoval", marcado: true });
    }

    if (auxilios.vulnerabilidade) {
        if (auxilios.vulnerabilidade.ajuda_de_custo) itens.push({ label: "Ajuda de Custo", marcado: true });
        if (auxilios.vulnerabilidade.itens_necessidades_basicas) itens.push({ label: "Itens de necessidades básicas", marcado: true });
        if (auxilios.vulnerabilidade.aluguel_social) itens.push({ label: "Aluguel Social", marcado: true });
        if (auxilios.vulnerabilidade.documentacao_civil) itens.push({ label: "Documentação civil", marcado: true });
        if (auxilios.vulnerabilidade.itens_uso_cotidiano) itens.push({ label: "Itens de uso cotidiano", marcado: true });
    }

    // Acessa 'calamidade' de forma segura
    if (auxilios.calamidade && auxilios.calamidade.beneficios_materiais) {
        itens.push({ label: "Benefícios Materiais/Consumo (Calamidade)", marcado: true });
    }

    const itensMarcados = itens.filter(item => item.marcado);
    
    return itensMarcados.length > 0 ? (
        <ul className="list-disc list-inside space-y-1">
            {itensMarcados.map((item, index) => (
                <li key={index} className="text-sm font-medium text-green-700">
                    {item.label}
                </li>
            ))}
        </ul>
    ) : (
        <p className="text-sm text-slate-500 italic">Nenhum auxílio específico marcado no requerimento.</p>
    );
};

// -------------------------------------------------------------------
// COMPONENTE PRINCIPAL
// -------------------------------------------------------------------

export default function InstrumentalDetalhe() {
    const navigate = useNavigate(); 
    
    // 🛑 CORREÇÃO V.88: Remove casoId da extração, pois ele não está na URL
    const { id: instrumentalId, unitName } = useParams<{ id: string, unitName: string }>(); 
    const { user } = useAuth();
    
    const [documento, setDocumento] = useState<InstrumentalDetalheType | null>(null);
    const [historico, setHistorico] = useState<HistoricoEventoLocal[]>([]);
    const [historicoCaso, setHistoricoCaso] = useState<HistoricoCasoLocal[]>([]); 
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    
    
    // 1. Fetch do Detalhe do Documento e do Histórico
    const fetchDetalhe = async () => {
        // 🛑 CORREÇÃO V.88: Simplifica a checagem inicial
        if (!instrumentalId) { 
            setError("ID do documento ausente. Verifique a URL.");
            setLoading(false);
            return;
        }
        setLoading(true);
        setError(null);
        
        try {
            // ✅ V.76: Usa o instrumentalId para buscar o detalhe
            const response = await fetchDetalheInstrumental(instrumentalId) as InstrumentalDetalheType;
            
            // 🚀 Garante que dados_concessao_jsonb é um objeto válido.
            let jsonbData = response.dados_concessao_jsonb;
            
            // Garante que é um objeto. Se for string, tenta parsear.
            if (typeof jsonbData === 'string' && jsonbData) {
                try {
                    response.dados_concessao_jsonb = JSON.parse(jsonbData);
                } catch (e) {
                    console.error("Falha de parsing local JSONB:", e);
                    response.dados_concessao_jsonb = {}; // Fallback para objeto vazio
                }
            } else if (!jsonbData || typeof jsonbData !== 'object') {
                response.dados_concessao_jsonb = {};
            }
            // 🛑 CORREÇÃO: O tipo do estado já é o tipo correto.
            setDocumento(response);

            const casoIdFromResponse = response.caso_id; // <<< EXTRAÇÃO DO ID DO CASO

            // --------------------------------------------------------
            // 🛑 V.88: BUSCA DO HISTÓRICO DE CASO (Utiliza ID do Response)
            // --------------------------------------------------------
            
            try {
                // 1b. INTEGRAÇÃO DA TIMELINE: Usa o instrumentalId
                const historicoDataReal: HistoricoEventoLocal[] = await fetchProcessoHistorico(instrumentalId); 
                setHistorico(historicoDataReal);
            } catch (histErr) {
                console.warn(`Falha ao carregar a Timeline do documento ${instrumentalId}.`, histErr);
                setHistorico([]); 
            }

            // 1c. INTEGRAÇÃO DO HISTÓRICO DE CASO (Pareceres Antigos)
            if (casoIdFromResponse) {
                const historicoCasoData: HistoricoCasoLocal[] = await fetchHistoricoCaso(String(casoIdFromResponse));
                // Filtra o item atual (instrumentalId) da lista de pareceres antigos do caso
                const pareceresAntigos = historicoCasoData.filter(h => String(h.id) !== instrumentalId); 
                setHistoricoCaso(pareceresAntigos);
            } else {
                setHistoricoCaso([]);
            }
            
        } catch (err: any) {
            setError(`Falha ao carregar o documento ID ${instrumentalId}. Detalhe: ${err.message}.`);
            toast.error("Erro de comunicação com o servidor.");
        } finally {
            setLoading(false);
        }
    };
    
    useEffect(() => {
        fetchDetalhe();
    }, [instrumentalId, user?.unit_id]); 
    

    const getStatusBadge = (status: string) => {
        const normalizedStatus = status ? status.toUpperCase().trim() : '';
        switch (normalizedStatus) {
            case 'DEFERIDO': return <Badge className="bg-green-600 hover:bg-green-600">DEFERIDO</Badge>;
            case 'INDEFERIDO': return <Badge variant="destructive">INDEFERIDO</Badge>;
            case 'ENVIADO_LOTE': return <Badge variant="secondary" className="bg-blue-200 text-blue-800">Enviado para Lote</Badge>;
            case 'EM_ANDAMENTO': return <Badge variant="outline" className="bg-yellow-100 text-yellow-800 border-yellow-500">EM ANDAMENTO</Badge>;
            default: return <Badge variant="outline">{status}</Badge>;
        }
    };
    
    // 🛑 NOVO HANDLER: Redireciona para a tela de edição (RequerimentoBE.tsx)
    const handleEdit = () => {
        if (instrumentalId && unitName) { 
            // 🚨 V.88: Se o sistema usa a Opção B de URL, este trecho PRECISA ser ajustado na navegação Front-end
            navigate(`/cras/${unitName}/instrumentais/editar/${instrumentalId}`);
        } else {
            toast.error("ID ou Unidade ausente para iniciar a edição.");
        }
    };
    
    const handlePrint = () => {
        if (instrumentalId && unitName) { 
            window.open(`/cras/${unitName}/instrumentais/${instrumentalId}/imprimir`, '_blank');
        } else {
            toast.error("Parâmetros de impressão incompletos (ID ou Unidade).");
        }
    };

    // 🛑 CORREÇÃO: Propriedades acessadas diretamente
    const canPrint = documento?.tipo_instrumental?.toUpperCase().trim()?.includes('PARECER SOCIAL');
    
    // 🛑 LÓGICA DE VISIBILIDADE DO BOTÃO EDITAR
    const isEditable = documento?.parecer_status?.toUpperCase().includes('EM_ANDAMENTO') || documento?.parecer_status?.toUpperCase().includes('RASCUNHO');


    if (loading) {
        return <div className="text-center p-10"><Loader2 className="h-8 w-8 animate-spin mx-auto text-blue-500" /> <span>Carregando detalhes do instrumental...</span></div>;
    }
    
    if (error || !documento || !documento.id) {
        return <div className="text-center p-10 space-y-4">
            <p className="text-xl text-red-600">{error || "Documento não encontrado ou ID inválido."}</p>
            <Button onClick={() => navigate(-1)}><ArrowLeft className="h-4 w-4 mr-2" /> Voltar</Button>
            
        </div>;
    }
    
    const d = documento;
    
    // 🚀 Garante que dadosRequerente é um objeto, mesmo que o JSONB esteja nulo no BD
    const dadosRequerente = d.dados_concessao_jsonb || {};
    const auxiliosSolicitados = dadosRequerente.auxilios_solicitados || {};
    

    return (
        // 🛑 CORREÇÃO: Uso de Card/CardHeader/CardTitle/CardContent
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <div className="flex justify-between items-start">
                        <div>
                            <CardTitle className="text-3xl flex items-center gap-2 text-slate-800">
                                <FileText className="h-7 w-7"/> {d.tipo_instrumental} <span className="text-xl font-normal text-slate-500">ID: {d.id}</span>
                            </CardTitle>
                            <p className="text-sm text-slate-500 mt-1">Assunto: {d.assunto || 'N/A'}</p>
                            <div className="mt-2 flex items-center gap-2">
                                {getStatusBadge(d.parecer_status)}
                                {/* 🛑 CORREÇÃO: Memo ID é acessado diretamente no objeto */}
                                {d.memo_id && <Badge variant="secondary" className="bg-blue-100 text-blue-700">Lote: {d.memo_id}</Badge>}
                            </div>
                        </div>
                        <div className="flex gap-2">
                            {/* 🛑 BOTÃO DE EDIÇÃO CONDICIONAL (Ajuste Operacional) 🛑 */}
                            {isEditable && (
                                <Button onClick={handleEdit} variant="secondary">
                                    <Pencil className="h-4 w-4 mr-2" /> Editar Conteúdo
                                </Button>
                            )}

                            {/* BOTÃO DE IMPRESSÃO */}
                            {canPrint && (
                                <Button onClick={handlePrint} variant="default" className="bg-red-700 hover:bg-red-800">
                                    <Printer className="h-4 w-4 mr-2" /> Imprimir Parecer
                                </Button>
                            )}
                            <Button onClick={() => navigate(-1)} variant="outline">
                            <ArrowLeft className="h-4 w-4 mr-2" /> Voltar
                        </Button>
                        </div>
                    </div>
                </CardHeader>
                
                <CardContent className="space-y-6">
                    
                    {/* 🛑 INTEGRAÇÃO CORRETA: AlertaHistoricoCaso (Única Instância) 🛑 */}
                    {historicoCaso.length > 0 && (
                        // 🛑 CORREÇÃO V.85: Passa o instrumentalIdAtual correto
                        <AlertaHistoricoCaso 
                            historico={historicoCaso} 
                            instrumentalIdAtual={instrumentalId!} 
                            unitName={unitName!} 
                        />
                    )}
                    
                    <div className="pt-4 border-t border-slate-200">
                        {/* 🛑 CORREÇÃO: Uso de TimelineProcesso */}
                        <TimelineProcesso eventos={historico} />
                    </div>
                    
                    <hr className="my-6 border-slate-200" /> 
                    
                    {/* 1. DADOS DO REQUERENTE (Identificação Completa) */}
                    <h3 className="text-xl font-semibold border-b pb-2 flex items-center gap-2 text-blue-700">
                        {/* 🛑 CORREÇÃO: Uso de User */}
                        <User className="h-5 w-5"/> DADOS DO REQUERENTE
                    </h3>
                    <div className="grid md:grid-cols-4 gap-4 text-sm">
                        <div className="col-span-2">
                            <p className="font-medium text-slate-600">Nome Completo:</p>
                            <p className="font-bold">{dadosRequerente.requerente_nome || 'N/A'}</p>
                        </div>
                        {/* 🛑 CORREÇÃO DE EXIBIÇÃO: DN, RG, CPF e NIS separados para clareza e formatação segura 🛑 */}
                        <div>
                            <p className="font-medium text-slate-600">Data de Nascimento (DN):</p>
                            <p className="font-bold">{formatDate(dadosRequerente.dn)}</p>
                        </div>
                         <div>
                            <p className="font-medium text-slate-600">RG:</p>
                            <p>{dadosRequerente.rg || 'N/A'}</p>
                        </div>
                        
                        <div>
                            <p className="font-medium text-slate-600">CPF:</p>
                            <p>{dadosRequerente.cpf || 'N/A'}</p>
                        </div>
                        <div>
                            <p className="font-medium text-slate-600">NIS:</p>
                            <p>{dadosRequerente.nis || 'N/A'}</p>
                        </div>
                        {/* FIM DA CORREÇÃO DE EXIBIÇÃO DE DOCUMENTOS */}
                        
                        <div className="col-span-2">
                            <p className="font-medium text-slate-600">Endereço (Rua, Cidade):</p>
                            <p>{dadosRequerente.endereco || 'N/A'} - Bairro: {dadosRequerente.bairro || 'N/A'}</p>
                            <p className="text-xs text-slate-400">Ponto de Referência: {dadosRequerente.ponto_referencia || 'N/A'}</p>
                        </div>
                        <div>
                            <p className="font-medium text-slate-600">Telefone:</p>
                            <p>{dadosRequerente.telefone || 'N/A'}</p>
                        </div>
                        <div>
                            <p className="font-medium text-slate-600">Cadastro CRAS?</p>
                            <p className="font-bold">{dadosRequerente.familia_possui_cadastro ? 'SIM' : 'NÃO'}</p>
                        </div>
                        <div>
                            <p className="font-medium text-slate-600">Data da Solicitação:</p>
                            <p>{formatDate(dadosRequerente.data_solicitacao)}</p>
                        </div>
                    </div>
                    
                    <hr className="my-6 border-slate-200" /> 
                    {/* 2. AUXÍLIOS SOLICITADOS (GRANULARIDADE CMAS) */}
                    <h3 className="text-xl font-semibold border-b pb-2 flex items-center gap-2 text-red-700">
                        {/* 🛑 CORREÇÃO: Uso de DollarSign */}
                        <DollarSign className="h-5 w-5"/> Auxílios Solicitados (Detalhado)
                    </h3>
                    
                    <div className="p-4 rounded border">
                        {mapAuxiliosMarcados(auxiliosSolicitados)}
                    </div>
                    
                    <div className="space-y-2">
                           <p className="font-medium text-slate-600">Observação do Requerente:</p>
                        <div className="p-3 bg-gray-50 border rounded text-sm italic">{dadosRequerente.observacao_requerente || 'Nenhuma observação registrada.'}</div>
                    </div>

                    
                    <hr className="my-6 border-slate-200" />
                    {/* 3. CONTEÚDO TÉCNICO E DECISÃO */}
                    <h3 className="text-xl font-semibold border-b pb-2 flex items-center gap-2 text-green-700">
                        {/* 🛑 CORREÇÃO: Uso de FileText */}
                        <FileText className="h-5 w-5"/> Análise Técnica e Conclusão
                    </h3>
                    
                    <div className="space-y-4">
                        <div className="p-4 bg-yellow-50 rounded border border-yellow-200">
                             <p className="font-semibold text-slate-800">Relato do Caso (Técnico):</p>
                            <p className="whitespace-pre-wrap leading-relaxed text-sm mt-1 break-words">{dadosRequerente.relato_caso_conteudo || 'N/A'}</p>
                        </div>
                        <div className="p-4 bg-green-50 rounded border border-green-200">
                            <p className="font-semibold text-slate-800">Parecer Social (Conclusão):</p>
                            <p className="whitespace-pre-wrap leading-relaxed text-sm mt-1 break-words">{dadosRequerente.parecer_social_conteudo || 'N/A'}</p>
                        </div>
                    </div>


                    {/* 4. DECISÃO FINANCEIRA */}
                    <hr className="my-6 border-slate-200" />
                    <h3 className="text-xl font-semibold border-b pb-2 flex items-center gap-2 text-red-700">
                        {/* 🛑 CORREÇÃO: Uso de CheckCircle */}
                        <CheckCircle className="h-5 w-5"/> Decisão Final e Concessão
                    </h3>
                    
                    <div className="bg-red-50 p-4 rounded border border-red-200 grid md:grid-cols-4 gap-4">
                        <div>
                            <p className="font-medium text-slate-600">Status Final:</p>
                            <p className="text-lg font-bold text-red-800">{d.parecer_status}</p>
                        </div>
                        <div>
                            <p className="font-medium text-slate-600">Valor Concedido:</p>
                            <p className="text-lg font-bold text-green-600">R$ {Number(d.valor_concessao || 0).toFixed(2)}</p>
                        </div>
                        {d.parecer_status === 'DEFERIDO' && (
                            <>
                                <div>
                                    <p className="font-medium text-slate-600">Agência p/ Depósito:</p>
                                    <p>{dadosRequerente.agencia || 'N/A'}</p>
                                </div>
                                <div>
                                    <p className="font-medium text-slate-600">Conta/PIX p/ Depósito:</p>
                                    <p>{dadosRequerente.conta || 'N/A'}</p>
                                </div>
                            </>
                        )}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}