// frontend/src/pages/Cras/GerarMemorando.tsx 

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useForm, Controller } from "react-hook-form";
import { toast } from 'react-toastify';
// 🛑 CORREÇÃO 2: Adicionado ListOrdered à importação de ícones 🛑
import { Loader2, FilePlus, ArrowLeft, Send, CheckSquare, Clock, ListOrdered } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

// Importações de UI 
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
// 🛑 CORREÇÃO DE SINTAXE: 'from' removido da string de caminho 🛑
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
// 🛑 CORREÇÃO 1: Remoção da importação do Separator 🛑

// Importações de Lógica
import { listPareceresPendentes, gerarMemorando, ParecerPendente } from '../../services/api'; 
import { CRAS_UNITS } from '../../hooks/usePermissoesSUAS';


// 🛑 Tipagem do Formulário de Emissão
interface FormValues {
    numero_memorando: string;
    data_emissao: string;
    // Lista de IDs selecionados para o lote (a ser implementado no futuro se a seleção for granular)
    // Por enquanto, o backend gera o lote com TODOS os pendentes.
}

export default function GerarMemorando() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { unitName } = useParams<{ unitName: string }>(); 

    const [pareceres, setPareceres] = useState<ParecerPendente[]>([]);
    const [loading, setLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const currentCrasName = CRAS_UNITS.find(u => u.urlName === unitName)?.name || 'Unidade CRAS';
    const loggedUnitId = user?.unit_id;

    const { handleSubmit, register, formState: { errors } } = useForm<FormValues>({
        defaultValues: {
            numero_memorando: '',
            data_emissao: new Date().toISOString().split('T')[0],
        }
    });

    // 1. Fetch dos Pareceres Pendentes (Todos)
    const fetchPareceres = useCallback(async () => {
        if (loggedUnitId === null || loggedUnitId === undefined) {
            setError("Usuário sem vínculo de unidade.");
            setLoading(false);
            return;
        }

        setLoading(true);
        setError(null);
        try {
            // Chama GET /memorandos/pareceres-pendentes (retorna TODOS os DEFERIDOS sem memo_id)
            const data: ParecerPendente[] = await listPareceresPendentes(loggedUnitId); 
            setPareceres(data);
        } catch (err: any) {
            console.error("Falha ao buscar pareceres pendentes:", err.message);
            setError("Não foi possível carregar a lista de pareceres pendentes.");
            toast.error("Erro ao buscar lista de pareceres.");
        } finally {
            setLoading(false);
        }
    }, [loggedUnitId]);

    useEffect(() => {
        fetchPareceres();
    }, [fetchPareceres]);
    
    
    // 2. Lógica de Submissão (Emissão do Lote)
    const onSubmit = async (data: FormValues) => {
        if (pareceres.length === 0) {
            toast.error("Não há pareceres pendentes para criar o lote.");
            return;
        }
        
        setIsSubmitting(true);
        try {
            // Chama POST /memorandos/gerar-lote (O backend vincula TODOS os pendentes encontrados)
            const response = await gerarMemorando(data); 

            toast.success(`🎉 ${response.message}`);
            
            // Navega de volta para a Gestão para ver o novo Memorando
            navigate(`/cras/${unitName}/beneficios/gestao-lotes`);

        } catch (error: any) {
            console.error("Erro ao gerar memorando:", error);
            toast.error(`Falha na emissão: ${error.message || "Erro desconhecido"}`);
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const totalValorLote = pareceres.reduce((acc, p) => acc + (p.valor_concessao || 0), 0);

    // Renderização
    if (loading) {
        return <div className="text-center p-10"><Loader2 className="h-8 w-8 animate-spin mx-auto text-blue-500" /> <span>Buscando pareceres pendentes...</span></div>;
    }

    if (error) {
        return <div className="text-center p-10 text-red-600">{error}</div>;
    }


    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center pb-2 border-b">
                <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-2">
                    <FilePlus className="h-7 w-7"/> Emissão de Lote de Pagamento ({currentCrasName})
                </h1>
                <Button onClick={() => navigate(-1)} variant="outline">
                    <ArrowLeft className="h-4 w-4 mr-2" /> Voltar à Gestão
                </Button>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                <Card className="shadow-lg border-blue-500 border-l-4">
                    <CardHeader>
                        <CardTitle className="text-xl flex items-center gap-2 text-blue-700">
                            <Send className="h-5 w-5"/> Dados de Emissão do Memorando
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid md:grid-cols-3 gap-6">
                        {/* 1. Número do Memorando */}
                        <div className="space-y-2">
                            <Label htmlFor="numero_memorando">Número do Memorando (Obrigatório)</Label>
                            <Input 
                                id="numero_memorando" 
                                placeholder="Ex: MEMORANDO nº 001/2025" 
                                {...register('numero_memorando', { required: "O número do memorando é obrigatório." })}
                                className={errors.numero_memorando ? "border-red-500" : ""}
                            />
                            {errors.numero_memorando && <p className="text-sm text-red-500 mt-1">{errors.numero_memorando.message}</p>}
                        </div>

                        {/* 2. Data de Emissão */}
                        <div className="space-y-2">
                            <Label htmlFor="data_emissao">Data de Emissão (Obrigatório)</Label>
                            <Input 
                                id="data_emissao" 
                                type="date" 
                                {...register('data_emissao', { required: "A data de emissão é obrigatória." })}
                                className={errors.data_emissao ? "border-red-500" : ""}
                            />
                            {errors.data_emissao && <p className="text-sm text-red-500 mt-1">{errors.data_emissao.message}</p>}
                        </div>

                        {/* 3. Totais do Lote */}
                        <div className="space-y-2 p-2 bg-blue-50 rounded">
                            <Label className="font-semibold text-blue-700">Resumo do Lote</Label>
                            <p className="text-sm">Processos Vinculados: <span className="font-bold text-lg">{pareceres.length}</span></p>
                            <p className="text-sm">Valor Total: <span className="font-bold text-lg text-green-700">R$ {totalValorLote.toFixed(2).replace('.', ',')}</span></p>
                        </div>
                    </CardContent>
                    
                    <CardFooter className="justify-end pt-4">
                        <Button type="submit" disabled={isSubmitting || pareceres.length === 0}>
                            {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckSquare className="mr-2 h-4 w-4" />}
                            Emitir Memorando e Criar Lote ({pareceres.length} Processos)
                        </Button>
                    </CardFooter>
                </Card>
            </form>

            {/* 🛑 SUBSTITUIÇÃO DO SEPARATOR POR HR 🛑 */}
            <hr className="my-6 border-slate-300" /> 
            
            {/* 🛑 SEÇÃO 2: LISTA DETALHADA DE PROCESSOS QUE SERÃO INCLUÍDOS 🛑 */}
            <Card className="shadow-sm">
                <CardHeader>
                    <CardTitle className="text-xl flex items-center gap-2 text-red-700">
                        <ListOrdered className="h-5 w-5"/> Pareceres Deferidos a serem Loteados ({pareceres.length})
                    </CardTitle>
                    <p className="text-sm text-slate-500">
                        **ATENÇÃO**: Todos os pareceres abaixo serão incluídos no lote.
                    </p>
                </CardHeader>
                <CardContent>
                    {pareceres.length === 0 ? (
                        <p className="text-slate-500 italic p-4 text-center">Nenhum Parecer Deferido pendente de loteamento foi encontrado.</p>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-[10%]">ID</TableHead>
                                    <TableHead className="w-[30%]">Requerente</TableHead>
                                    <TableHead className="w-[30%]">Assunto/Detalhe</TableHead>
                                    <TableHead>Data</TableHead>
                                    <TableHead className="text-right">Valor</TableHead>
                                    <TableHead>Técnico</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {pareceres.map((parecer) => (
                                    <TableRow key={parecer.id}>
                                        <TableCell className="font-medium">{parecer.id}</TableCell>
                                        <TableCell>{parecer.requerente_nome}</TableCell>
                                        <TableCell><Badge variant="secondary" className="bg-slate-100 text-slate-700">{parecer.assunto}</Badge></TableCell>
                                        <TableCell>{new Date(parecer.data_atendimento).toLocaleDateString('pt-BR')}</TableCell>
                                        <TableCell className="text-right font-semibold text-green-700">R$ {parecer.valor_concessao.toFixed(2).replace('.', ',')}</TableCell>
                                        <TableCell>{parecer.servidor_nome}</TableCell>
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