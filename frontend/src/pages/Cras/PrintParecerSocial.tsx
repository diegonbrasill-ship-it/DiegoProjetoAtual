// frontend/src/pages/Cras/PrintParecerSocial.tsx 

import React, { useState, useEffect, forwardRef } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Loader2 } from 'lucide-react';

// Importações de Lógica e Tipagem
import { fetchDetalheInstrumental } from '../../services/api'; 
import { InstrumentalDetalheType as InstrumentalDetalheApiType } from '../../services/api'; // Importa o tipo base da API


// 🛑 CORREÇÃO CRÍTICA: Interface de Estado Expandida
// Esta interface deve conter TUDO que o componente acessa (que vem do DB + JSONB)
interface InstrumentalDetalheType {
    id: number;
    // Propriedades que estavam faltando/gerando erro TS2739:
    tipo_instrumental: string; // Faltava
    assunto: string | null;
    servidor_nome: string; // Faltava
    data_instrumental: string; // Faltava
    
    parecer_status: string;
    valor_concessao: number | string; 
    memo_id: number | null; // Faltava (embora não usado na impressão, pode vir no objeto)
    
    // Outras propriedades necessárias
    dados_concessao_jsonb: any; 
    caso_id: number | null;
}

// 🛑 INTERFACE DE DADOS REQUERIDOS (EXTRAÍDOS DO JSONB) 🛑
interface RequerenteData {
    requerente_nome: string;
    cpf: string;
    rg: string;
    dn: string; // Data de Nascimento
    endereco: string;
    bairro: string;
    ponto_referencia: string;
    telefone: string;
    observacao_requerente: string;
    relato_caso_conteudo: string;
    parecer_social_conteudo: string;
    data_solicitacao: string;
    auxilios_solicitados: any;
    // Dados bancários que podem ser acessados
    agencia?: string;
    conta?: string;
}


// -------------------------------------------------------------------
// 🛠️ FUNÇÃO AUXILIAR: RENDERIZA OS ITENS DE AUXÍLIO (Mantida)
// -------------------------------------------------------------------

interface AuxiliosMarcados {
    natalidade?: { [key: string]: boolean };
    vulnerabilidade?: { [key: string]: boolean };
    calamidade?: { [key: string]: boolean };
}

const mapAuxiliosMarcadosPrint = (auxilios: AuxiliosMarcados) => {
    const itens: { label: string, marcado: boolean }[] = [];

    // Mapeamento I - Natalidade
    if (auxilios.natalidade) {
        if (auxilios.natalidade.kit_enxoval) itens.push({ label: "Auxílio Natalidade (Kit Enxoval)", marcado: true });
        if (auxilios.natalidade.pecunia_custo_enxoval) itens.push({ label: "Auxílio Natalidade (Pecúnia)", marcado: true });
    }

    // Mapeamento II - Vulnerabilidade Temporária
    if (auxilios.vulnerabilidade) {
        if (auxilios.vulnerabilidade.ajuda_de_custo) itens.push({ label: "Ajuda de Custo", marcado: true });
        if (auxilios.vulnerabilidade.itens_necessidades_basicas) itens.push({ label: "Itens de necessidades básicas", marcado: true });
        if (auxilios.vulnerabilidade.aluguel_social) itens.push({ label: "Aluguel Social", marcado: true });
        if (auxilios.vulnerabilidade.documentacao_civil) itens.push({ label: "Documentação civil", marcado: true });
        if (auxilios.vulnerabilidade.itens_uso_cotidiano) itens.push({ label: "Itens de uso cotidiano", marcado: true });
    }

    // Mapeamento III - Calamidade Pública
    if (auxilios.calamidade && auxilios.calamidade.beneficios_materiais) {
        itens.push({ label: "Benefícios Materiais/Consumo (Calamidade)", marcado: true });
    }

    const itensMarcados = itens.filter(item => item.marcado);
    
    return itensMarcados.length > 0 ? itensMarcados.map(item => item.label).join('; ') : 'Nenhum auxílio específico concedido.';
};


// -------------------------------------------------------------------
// COMPONENTE DE VISUALIZAÇÃO DE IMPRESSÃO
// -------------------------------------------------------------------

interface PrintContentProps {
    instrumental: InstrumentalDetalheType;
    requerente: RequerenteData;
    unitName: string;
}

const PrintParecerSocialContent = forwardRef<HTMLDivElement, PrintContentProps>(({ instrumental, requerente, unitName }, ref) => {
    
    const dataInstrumental = new Date(instrumental.data_instrumental).toLocaleDateString('pt-BR');
    const dataNascimento = requerente.dn ? new Date(requerente.dn).toLocaleDateString('pt-BR') : 'N/A';
    const auxiliosConcedidos = mapAuxiliosMarcadosPrint(requerente.auxilios_solicitados || {});
    const valorFormatado = Number(instrumental.valor_concessao).toFixed(2);

    return (
        <div ref={ref} className="p-8 font-serif text-base print:p-0 print:text-black">
            
            {/* CABEÇALHO OFICIAL */}
            <div className="text-center mb-8">
                <h1 className="text-xl font-bold uppercase mb-1">Parecer Social</h1>
                <h2 className="text-lg font-semibold uppercase">{unitName.toUpperCase()}</h2>
                <p className="text-sm">Secretaria Municipal de Desenvolvimento Social e Habitação</p>
                <p className="text-sm mt-4">Nº do Documento: {instrumental.id}/{new Date().getFullYear()}</p>
            </div>

            {/* DADOS DO REQUERENTE */}
            <h3 className="text-lg font-bold mt-8 mb-3 border-b border-black pb-1">1. IDENTIFICAÇÃO DO REQUERENTE</h3>
            <div className="text-sm space-y-1 mb-4">
                <p><strong>Nome:</strong> {requerente.requerente_nome}</p>
                <p><strong>Nascimento:</strong> {dataNascimento} | <strong>RG:</strong> {requerente.rg} | <strong>CPF:</strong> {requerente.cpf}</p>
                <p><strong>Endereço:</strong> {requerente.endereco}, Bairro: {requerente.bairro} ({requerente.ponto_referencia ? `Ponto de Ref.: ${requerente.ponto_referencia}` : ''})</p>
                <p><strong>Telefone:</strong> {requerente.telefone || 'N/A'}</p>
                <p><strong>Data da Solicitação:</strong> {new Date(requerente.data_solicitacao).toLocaleDateString('pt-BR')}</p>
            </div>
            
            {/* CONTEÚDO TÉCNICO */}
            <h3 className="text-lg font-bold mt-8 mb-3 border-b border-black pb-1">2. RELATO E ANÁLISE TÉCNICA</h3>
            <div className="space-y-4 text-sm mb-4">
                <div>
                    <p className="font-semibold mb-1">Relato do Caso (Técnico):</p>
                    <p className="whitespace-pre-wrap border p-2 min-h-[100px] border-gray-300">
                        {requerente.relato_caso_conteudo || 'Relato não preenchido no requerimento.'}
                    </p>
                </div>
                <div>
                    <p className="font-semibold mb-1">Parecer Social (Conclusão):</p>
                    <p className="whitespace-pre-wrap border p-2 min-h-[150px] border-gray-300">
                        {requerente.parecer_social_conteudo || 'Parecer não preenchido no requerimento.'}
                    </p>
                </div>
            </div>

            {/* DECISÃO FINAL */}
            <h3 className="text-lg font-bold mt-8 mb-3 border-b border-black pb-1">3. CONCLUSÃO E DECISÃO</h3>
            <div className="text-sm space-y-2 mb-8">
                <p><strong>Decisão Final:</strong> <span className={`font-bold uppercase ${instrumental.parecer_status === 'DEFERIDO' ? 'text-green-700' : 'text-red-700'}`}>{instrumental.parecer_status}</span></p>
                <p><strong>Auxílios Concedidos:</strong> {auxiliosConcedidos}</p>
                <p><strong>Valor Concedido:</strong> <span className="font-bold">R$ {valorFormatado}</span></p>
            </div>

            {/* ASSINATURA E DATA */}
            <div className="mt-16 text-center text-sm">
                <p className="mb-10">Patos/PB, {dataInstrumental}.</p>
                <p>__________________________________________________</p>
                <p className="font-bold">{instrumental.servidor_nome || 'NOME DO(A) TÉCNICO(A) RESPONSÁVEL'}</p>
                <p>Técnico(a) de Nível Superior - {instrumental.tipo_instrumental}</p>
            </div>
            
        </div>
    );
});


// -------------------------------------------------------------------
// Componente Wrapper para Busca de Dados e Impressão
// -------------------------------------------------------------------

export default function PrintParecerSocial() {
    const { id, unitName } = useParams<{ id: string, unitName: string }>();
    // 🛑 CORREÇÃO: Usando a interface local completa
    const [documento, setDocumento] = useState<InstrumentalDetalheType | null>(null);
    const [requerenteData, setRequerenteData] = useState<RequerenteData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    
    // 1. Fetch do Detalhe do Documento
    const fetchDetalhe = async () => {
        if (!id) return;
        setLoading(true);
        setError(null);
        
        try {
            // 🛑 CORREÇÃO: Cast para a interface local completa, que agora satisfaz todas as propriedades
            const response: InstrumentalDetalheType = await fetchDetalheInstrumental(id) as InstrumentalDetalheType; 
            
            let data = response;

            // TRATAMENTO E EXTRAÇÃO DE JSONB
            let jsonbParsed = data.dados_concessao_jsonb;

            if (typeof jsonbParsed === 'string' && jsonbParsed) {
                try {
                    jsonbParsed = JSON.parse(jsonbParsed);
                } catch (e) {
                    console.error("Falha ao parsear JSONB:", e);
                    jsonbParsed = {}; 
                }
            } else if (!jsonbParsed) {
                 jsonbParsed = {};
            }

            // 🛑 CORREÇÃO DA RESTRIÇÃO: Torna a verificação do tipo robusta 🛑
            const tipoDocumento = data.tipo_instrumental?.toLowerCase().trim();
            
            if (!tipoDocumento || !tipoDocumento.includes('parecer social')) {
                throw new Error("O tipo de documento encontrado não corresponde a um Parecer Social para impressão.");
            }
            
            setDocumento(data);
            setRequerenteData(jsonbParsed as RequerenteData); // Tipagem forçada para os dados extraídos

        } catch (err: any) {
            console.error("Erro ao carregar detalhes:", err);
            setError(`Falha ao carregar o Parecer Social ID ${id}. Detalhe: ${err.message}`);
            toast.error("Erro ao buscar dados do parecer para impressão.");
        } finally {
            setLoading(false);
        }
    };
    
    useEffect(() => {
        fetchDetalhe();
    }, [id]);

    /**
     * 🟢 Implementação Crítica: window.print() (OTIMIZADA)
     * Aciona a impressão de forma mais confiável após o carregamento total.
     */
    useEffect(() => {
        if (!loading && !error && documento && requerenteData) {
            // 🛑 OTIMIZAÇÃO: Reduzido o delay para garantir que o diálogo de impressão abra sem ser bloqueado.
            const timer = setTimeout(() => {
                window.print();
            }, 100); 
            return () => clearTimeout(timer);
        }
    }, [loading, error, documento, requerenteData]);

    if (loading) {
        return <div className="text-center p-10"><Loader2 className="h-8 w-8 animate-spin mx-auto text-blue-500" /> <span>Preparando Parecer Social para impressão...</span></div>;
    }
    if (error) {
        return <div className="text-center p-10 text-red-600 font-semibold">{error}</div>;
    }

    if (!documento || !requerenteData || !unitName) {
         return <div className="text-center p-10 text-red-600 font-semibold">Dados de impressão incompletos.</div>
    }

    return (
        <PrintParecerSocialContent
            instrumental={documento}
            requerente={requerenteData}
            unitName={unitName!}
        />
    );
}