// frontend/src/pages/Cras/PrintMemorando.tsx 

import React, { forwardRef, useEffect, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2 } from 'lucide-react';

// Importações de Lógica e Tipagem
import { fetchMemoPareceres } from '../../services/api'; 

// 🛑 INTERFACE COMPLETA E CORRIGIDA 🛑
interface ParecerPrintData {
    requerente_nome: string; // RESTAURADO
    servidor_nome: string;   // RESTAURADO
    parecer_status: string;
    valor_concessao: number | string;
    beneficio_solicitado_nome: string; // Campo novo
    data_atendimento: string; // Necessário para MOCK da data de emissão
}

// 🛑 INTERFACE SIMPLIFICADA DE DADOS NECESSÁRIOS PARA O MEMORANDO
interface MemorandoPrintData {
    numero_memorando: string;
    data_emissao: string;
    unidade_emissora: string;
    coordenador_nome: string; 
    pareceres: ParecerPrintData[]; // Usa a tipagem atualizada
}

// 🛑 Componente de Impressão (Visualização da Estrutura Oficial)
const PrintMemorandoContent = forwardRef<HTMLDivElement, MemorandoPrintData>(({ 
    numero_memorando, data_emissao, unidade_emissora, coordenador_nome, pareceres 
}, ref) => {

    const dataObj = new Date(data_emissao);
    const dia = dataObj.getDate().toString().padStart(2, '0');
    const mes = dataObj.toLocaleString('pt-BR', { month: 'long' });
    const ano = dataObj.getFullYear();
    const dataFormatada = `Patos/PB, em ${dia} de ${mes} de ${ano}.`;
    
    // O memo deve ter pelo menos 15 linhas (estética do documento oficial)
    const MIN_ROWS = 15;
    const totalPareceres = pareceres.length;

    // 🛑 FUNÇÃO AUXILIAR OBSOLETA REMOVIDA 🛑

    return (
        <div ref={ref} className="p-8 font-serif text-base print:p-0 print:text-black">
            
            {/* CABEÇALHO E DATA */}
            <div className="text-center mb-6">
                <p className="font-bold">{unidade_emissora} (ÁREA DO SÃO SEBASTIÃO)</p>
            </div>
            
            <div className="flex justify-between mb-8 text-sm">
                <span className="font-bold">MEMORANDO nº {numero_memorando}</span>
                <span>{dataFormatada}</span>
            </div>

            {/* DESTINATÁRIO E ASSUNTO */}
            <div className="mb-8">
                <p className="font-semibold">Ao Setor de Benefícios Eventuais - SEMUDESH</p>
                <p className="font-semibold mt-1">Assunto: Solicitação de Benefícios Eventuais.</p>
            </div>

            <p className="mb-4">Prezado(a) Senhor(a),</p>
            <p className="mb-6">
                Encaminhamos a Vossa Senhoria a listagem de beneficiários com parecer técnico 
                para a concessão de Benefícios Eventuais, conforme Resolução CMAS e 
                em conformidade com a Lei Federal n° 8.724/93.
            </p>

            {/* 🛑 TABELA DE CONCESSÃO (CORRIGIDA) 🛑 */}
            <Table className="border border-black my-8">
                <TableHeader>
                    <TableRow className="bg-gray-100 border-b border-black">
                        <TableHead className="w-[30%] font-bold text-black border-r border-black p-2">NOME</TableHead>
                        <TableHead className="w-[30%] font-bold text-black border-r border-black p-2">BENEFÍCIO SOLICITADO</TableHead>
                        <TableHead className="w-[20%] font-bold text-black border-r border-black p-2 text-center">STATUS</TableHead>
                        <TableHead className="w-[20%] font-bold text-black p-2 text-right">VALOR</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {pareceres.map((p, index) => (
                        <TableRow key={index} className="border-b border-black">
                            {/* 🛑 CORRIGIDO: Usa o nome do Requerente 🛑 */}
                            <TableCell className="border-r border-black p-2">{p.requerente_nome}</TableCell>
                            
                            {/* CORRIGIDO: Usa o nome específico do Benefício (do Backend) */}
                            <TableCell className="border-r border-black p-2">{p.beneficio_solicitado_nome}</TableCell>
                            
                            <TableCell className="border-r border-black p-2 text-center font-semibold">{p.parecer_status}</TableCell>
                            <TableCell className="p-2 text-right">R$ {Number(p.valor_concessao).toFixed(2)}</TableCell>
                        </TableRow>
                    ))}
                    {/* Linhas vazias para preencher o memorando se necessário (estética do documento) */}
                    {[...Array(totalPareceres < MIN_ROWS ? MIN_ROWS - totalPareceres : 0)].map((_, i) => (
                        <TableRow key={`empty-${i}`} className="border-b border-black">
                            <TableCell className="border-r border-black p-2">&nbsp;</TableCell>
                            <TableCell className="border-r border-black p-2">&nbsp;</TableCell>
                            <TableCell className="border-r border-black p-2">&nbsp;</TableCell>
                            <TableCell className="p-2 text-right">&nbsp;</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>


            {/* ASSINATURA */}
            <div className="mt-16 text-center">
                <p className="mb-20">Atenciosamente,</p>
                <p>__________________________________________________</p>
                <p className="font-bold">{coordenador_nome || 'Nome da Coordenadora'}</p>
                <p>Coordenadora</p>
            </div>
        </div>
    );
});
PrintMemorandoContent.displayName = 'PrintMemorandoContent';


// -------------------------------------------------------------------
// Componente Wrapper para Busca de Dados e Impressão (Mantido)
// -------------------------------------------------------------------

export default function PrintMemorando() {
    const { id, unitName } = useParams<{ id: string, unitName: string }>();
    
    // 🛑 Dados Hardcoded (Manter para ambiente de testes e preencher os dados)
    // O nome do Coordenador deve vir de um contexto de usuário ou de uma API de unidade, mas mantemos o mock por enquanto.
    const MOCK_COORDINATOR = 'Juliana Simplício Silva'; 
    const MOCK_UNIT_NAME = unitName ? unitName.toUpperCase() : 'CRAS GERALDA MEDEIROS';
    const MOCK_NUMERO = `0${id || '00'}/2025`;

    const [memoData, setMemoData] = useState({ numero_memorando: MOCK_NUMERO, data_emissao: new Date().toISOString() });
    const [pareceres, setPareceres] = useState<ParecerPrintData[]>([]); // Tipagem ajustada
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchDetalhe = async () => {
        if (!id) return setError("ID do Memorando ausente.");
        setLoading(true);
        setError(null);
        try {
            // BUSCA OS PARECERES (O backend agora retorna todos os pareceres vinculados com o campo CORRETO)
            const pareceresResponse: ParecerPrintData[] = await fetchMemoPareceres(Number(id)); // Usamos a interface local para tipar
            
            // NOTE: A data de emissão do memorando DEVE vir de uma query do próprio memorando (tabela memorandos),
            // mas aqui usamos a data do primeiro parecer como mock, caso a API do memorando não seja buscada.
            const dataEmissao = pareceresResponse.length > 0 
                ? pareceresResponse[0].data_atendimento || new Date().toISOString()
                : new Date().toISOString();
            
            setMemoData({
                numero_memorando: MOCK_NUMERO, 
                data_emissao: dataEmissao,
            });
            
            const allPareceres = pareceresResponse || [];

            setPareceres(allPareceres);
            
            if (allPareceres.length === 0) {
                 setError("Nenhum parecer encontrado para este memorando.");
            }

        } catch (err: any) {
            setError(`Falha ao carregar Memorando: ${err.message}`);
            toast.error("Erro ao buscar dados do memorando para impressão.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchDetalhe();
    }, [id]);

    /**
     * Implementação Crítica: window.print()
     * Aciona a impressão de forma confiável após o carregamento.
     */
    useEffect(() => {
        if (!loading && !error && pareceres.length > 0) {
            const timer = setTimeout(() => {
                window.print();
            }, 100);
            return () => clearTimeout(timer);
        }
    }, [loading, error, pareceres]);

    if (loading) {
        return <div className="text-center p-10"><Loader2 className="h-8 w-8 animate-spin mx-auto text-blue-500" /> <span>Preparando Memorando...</span></div>;
    }
    
    if (error) {
        // Se a busca falhar ou retornar zero, exibe o erro.
        return <div className="text-center p-10 text-red-600 font-semibold">{error}</div>;
    }

    return (
        <PrintMemorandoContent
            numero_memorando={memoData.numero_memorando}
            data_emissao={memoData.data_emissao}
            unidade_emissora={MOCK_UNIT_NAME}
            coordenador_nome={MOCK_COORDINATOR}
            pareceres={pareceres}
        />
    );
}