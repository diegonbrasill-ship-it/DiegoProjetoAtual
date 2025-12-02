// frontend/src/pages/Cras/GestaoMemorandos.tsx 

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Loader2, ListOrdered, Printer, Clock, FilePlus, RefreshCw, AlertTriangle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

// Importações de UI 
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
// 🛑 IMPORTAÇÃO REMOVIDA: Separator (Substituído por <hr>) 🛑

// 🛑 IMPORTAÇÃO DO PAINEL INTELIGENTE 🛑
import { PainelSugestaoLotes } from '@/components/Cras/PainelSugestaoLotes'; 

// Importações de Lógica
import { listMemorandos, Memorando } from '../../services/api'; 
import { CRAS_UNITS } from '../../hooks/usePermissoesSUAS';


export default function GestaoMemorandos() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { unitName } = useParams<{ unitName: string }>(); 

    const [memorandos, setMemorandos] = useState<Memorando[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const currentCrasName = CRAS_UNITS.find(u => u.urlName === unitName)?.name || 'Unidade CRAS';

    // Fetch da Lista de Memorandos Gerados
    const fetchMemorandos = async () => {
        setLoading(true);
        setError(null);
        try {
            // Chama GET /memorandos (lista todos os lotes da unidade)
            const data: Memorando[] = await listMemorandos(); 
            setMemorandos(data);
        } catch (err: any) {
            console.error("Falha ao buscar memorandos:", err.message);
            setError("Não foi possível carregar a lista de memorandos.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchMemorandos();
    }, [user?.unit_id]); 


    // Handler para impressão do Memorando
    const handlePrint = (memoId: number) => {
        // Rota de impressão: Abre em nova aba
        window.open(`/cras/${unitName}/beneficios/memorandos/${memoId}/imprimir`, '_blank');
    };

    // Handler para ir à tela de Gerar Memorando (A ser criada/implementada)
    const handleGerarNovoMemorando = () => {
        // Assume que existe uma rota para iniciar o processo de geração/emissão do memorando
        navigate(`/cras/${unitName}/beneficios/gerar-memorando`);
    };

    // Auxiliar para exibir status com estilo
    const getStatusBadge = (status: string) => {
        const normalizedStatus = status ? status.toUpperCase().trim() : '';
        switch (normalizedStatus) {
            case 'PAGO':
            case 'PROCESSADO': 
                return <Badge className="bg-green-600">PAGO/PROCESSADO</Badge>;
            case 'EMITIDO':
                return <Badge variant="secondary" className="bg-blue-200 text-blue-800"><Clock className="h-3 w-3 mr-1" /> EMITIDO</Badge>;
            case 'RECEBIDO_SETOR':
                return <Badge variant="secondary" className="bg-yellow-200 text-yellow-800"><AlertTriangle className="h-3 w-3 mr-1" /> RECEBIDO NO SETOR</Badge>;
            case 'CANCELADO':
                return <Badge variant="destructive">CANCELADO</Badge>;
            default:
                return <Badge variant="outline">{status}</Badge>;
        }
    };
    
    // Renderização
    if (loading) {
        return <div className="text-center p-10"><Loader2 className="h-8 w-8 animate-spin mx-auto text-blue-500" /> <span>Carregando gestão de memorandos...</span></div>;
    }

    if (error) {
        return <div className="text-center p-10 text-red-600">{error}</div>;
    }

    return (
        <div className="space-y-6">
            
            {/* 🛑 CABEÇALHO DA TELA DE GESTÃO 🛑 */}
            <div className="flex justify-between items-center pb-2 border-b">
                <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-2">
                    <ListOrdered className="h-7 w-7"/> Gestão de Lotes de Benefícios ({currentCrasName})
                </h1>
                {/* Botão de Ação: Gerar Novo Memorando */}
                <Button 
                    onClick={handleGerarNovoMemorando} 
                    variant="default" 
                    className="bg-red-700 hover:bg-red-800"
                >
                    <FilePlus className="h-4 w-4 mr-2" /> Gerar Novo Memorando
                </Button>
            </div>
            
            {/* 🛑 PAINEL 1: SUGESTÕES INTELIGENTES DE LOTE (O que precisa ser feito) 🛑 */}
            <PainelSugestaoLotes />

            {/* 🛑 SUBSTITUIÇÃO DO SEPARATOR POR HR 🛑 */}
            <hr className="my-6 border-slate-300" /> 

            {/* 🛑 PAINEL 2: HISTÓRICO DE MEMORANDOS EMITIDOS (O que já foi feito) 🛑 */}
            <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle className="text-xl flex items-center gap-2 text-blue-700">
                        <ListOrdered className="h-5 w-5"/> Histórico de Memorandos Emitidos
                    </CardTitle>
                    <p className="text-sm text-slate-500">Acompanhe o status e os dados de emissão dos lotes.</p>
                </CardHeader>
                
                <CardContent>
                    {memorandos.length === 0 ? (
                        <p className="text-slate-500 italic p-4 text-center">Nenhum Memorando foi emitido por esta unidade ainda.</p>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-[15%]">Nº Memorando</TableHead>
                                    <TableHead className="w-[15%]">Data Emissão</TableHead>
                                    <TableHead>Processos</TableHead>
                                    <TableHead>Emitido Por</TableHead>
                                    <TableHead>Status Atual</TableHead>
                                    <TableHead className="text-right w-[15%]">Ações</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {memorandos.map((memo) => (
                                    <TableRow key={memo.id}>
                                        <TableCell className="font-medium">{memo.numero_memorando}</TableCell>
                                        <TableCell>{new Date(memo.data_emissao).toLocaleDateString('pt-BR')}</TableCell>
                                        <TableCell>{memo.total_pareceres} pareceres</TableCell>
                                        <TableCell>{memo.servidor_emissor_nome}</TableCell>
                                        <TableCell>{getStatusBadge(memo.status)}</TableCell>
                                        <TableCell className="text-right">
                                            <Button 
                                                onClick={() => handlePrint(memo.id)} 
                                                variant="outline" 
                                                size="sm" 
                                                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                            >
                                                <Printer className="h-4 w-4 mr-2" /> Imprimir
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}