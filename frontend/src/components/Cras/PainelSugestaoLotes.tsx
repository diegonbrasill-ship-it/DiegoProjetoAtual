// frontend/src/components/Cras/PainelSugestaoLotes.tsx
import React, { useEffect, useState } from 'react';
// 🛑 CORREÇÃO V.113: Importa a tipagem canônica da SugestaoLote do api.ts
import { fetchSugestaoLotes, SugestaoLote } from '../../services/api'; 
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DollarSign, Clock, AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

// 🛑 INTERFACE REMOVIDA: A declaração de interface local SugestaoLote[] foi removida
// pois agora é importada diretamente da API (fetchSugestaoLotes).

export const PainelSugestaoLotes: React.FC = () => {
    const { user } = useAuth();
    const [sugestoes, setSugestoes] = useState<SugestaoLote[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loggedUnitId = user?.unit_id;

    // Função para buscar os dados (executada no useEffect e no refresh)
    const loadSugestoes = async () => {
        if (loggedUnitId === null || loggedUnitId === undefined) {
            setError("Usuário não está vinculado a uma unidade. Acesso negado.");
            setLoading(false);
            return;
        }

        setLoading(true);
        setError(null);
        try {
            // Chama a rota, o API.TS já aplica o parsing seguro (V.108)
            // 🛑 V.113: Não precisa mais de map, o retorno já é SugestaoLote[] do api.ts.
            const data: SugestaoLote[] = await fetchSugestaoLotes(loggedUnitId);
            
            setSugestoes(data);
        } catch (err: any) {
            console.error("Erro ao carregar sugestões de lote:", err);
            setError("Não foi possível carregar as sugestões de lote. Verifique a API.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadSugestoes();
    }, [loggedUnitId]);

    const totalGeral = sugestoes.reduce((acc, item) => acc + item.total_valor, 0);
    const totalProcessosGeral = sugestoes.reduce((acc, item) => acc + item.total_processos, 0);

    if (error) {
        return (
            <Card className="border-red-500">
                <CardHeader>
                    <CardTitle className="text-xl text-red-700 flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5"/> Erro de Carregamento
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <p>{error}</p>
                    <Button onClick={loadSugestoes} className="mt-4" variant="outline">
                        <RefreshCw className="h-4 w-4 mr-2"/> Tentar Novamente
                    </Button>
                </CardContent>
            </Card>
        );
    }

    if (loading) {
        return (
            <Card>
                <CardContent className="p-6 text-center">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto text-blue-500" />
                    <p className="mt-2 text-sm text-slate-600">Buscando pareceres deferidos e pendentes...</p>
                </CardContent>
            </Card>
        );
    }
    
    // Condição de sucesso: Painel de Sugestão
    return (
        <Card className="shadow-lg">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xl font-bold flex items-center gap-2 text-red-700">
                    <Clock className="h-5 w-5"/> Sugestões de Lote Pendentes
                </CardTitle>
                <Button onClick={loadSugestoes} variant="ghost" size="icon">
                    <RefreshCw className="h-4 w-4"/>
                </Button>
            </CardHeader>
            <CardContent>
                {totalProcessosGeral === 0 ? (
                    <div className="p-4 bg-green-50 border border-green-200 rounded text-center">
                        <p className="font-semibold text-green-700">🎉 Parabéns! Não há pareceres deferidos pendentes de lote na sua unidade.</p>
                    </div>
                ) : (
                    <>
                        <p className="text-sm text-slate-600 mb-4">
                            Processos deferidos, aguardando emissão do Memorando, agrupados por tipo de Benefício Eventual.
                        </p>
                        
                        <Table>
                            <TableHeader className="bg-gray-100">
                                <TableRow>
                                    <TableHead className="w-[60%] font-bold text-gray-700">Tipo de Benefício</TableHead>
                                    <TableHead className="text-center font-bold text-gray-700">Processos</TableHead>
                                    <TableHead className="text-right font-bold text-gray-700">Valor Total</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {sugestoes.map((sugestao) => (
                                    <TableRow key={sugestao.key} className="hover:bg-yellow-50">
                                        <TableCell className="font-medium text-slate-800">{sugestao.tipo_beneficio}</TableCell>
                                        <TableCell className="text-center">{sugestao.total_processos}</TableCell>
                                        <TableCell className="text-right font-semibold text-green-700">
                                            R$ {sugestao.total_valor.toFixed(2).replace('.', ',')}
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {/* Linha de Totais */}
                                <TableRow className="bg-red-50 font-extrabold border-t-2 border-red-300">
                                    <TableCell>TOTAL GERAL PENDENTE</TableCell>
                                    <TableCell className="text-center">{totalProcessosGeral}</TableCell>
                                    <TableCell className="text-right text-red-700">
                                        R$ {totalGeral.toFixed(2).replace('.', ',')}
                                    </TableCell>
                                </TableRow>
                            </TableBody>
                        </Table>
                    </>
                )}
            </CardContent>
        </Card>
    );
};