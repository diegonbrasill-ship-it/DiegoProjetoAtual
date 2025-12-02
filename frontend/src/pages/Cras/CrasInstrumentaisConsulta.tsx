// frontend/src/pages/Cras/CrasInstrumentaisConsulta.tsx 

import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Loader2, FileText, PlusCircle, Search as SearchIcon, ArrowRight, Clock } from 'lucide-react';
import { toast } from 'react-toastify';

// Importações de UI 
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

// Importações de Lógica
import { listInstrumentais, InstrumentalListado } from '../../services/api'; 
import { useAuth } from '@/contexts/AuthContext';
import { CRAS_UNITS } from '../../hooks/usePermissoesSUAS';
// 🟢 IMPORTAÇÃO ADICIONADA (Para futuras verificações de lista)
import { PARECER_SOCIAL_BE_TYPE } from "../../constants/InstrumentalTypes";


export default function CrasInstrumentaisConsulta() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { unitName } = useParams<{ unitName: string }>(); 
    
    const [instrumentais, setInstrumentais] = useState<InstrumentalListado[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    
    // Lógica para nome da unidade (assumindo CRAS_UNITS está em usePermissoesSUAS)
    const unitDisplayName = useMemo(() => {
        const unitId = user?.unit_id;
        if (!unitId) return unitName || 'Sua Unidade';

        const unitData = CRAS_UNITS.find(u => u.id === unitId);
        
        if (unitData) {
            return unitData.name;
        }
        return unitName || 'Sua Unidade'; 
    }, [user, unitName]);


    // Função para carregar os dados
    // 🛑 LIMPEZA: Remoção do parâmetro shouldDelay e do atraso de 300ms.
    const fetchInstrumentais = async () => {
        setLoading(true);
        setError(null);
        
        const unitId = user?.unit_id;
        
        try {
            const data: InstrumentalListado[] = await listInstrumentais({ unitId: unitId ? String(unitId) : undefined }); 
            setInstrumentais(data);
        } catch (err: any) {
            console.error("Erro ao carregar lista de instrumentais:", err);
            // 🛑 LIMPEZA: Remoção do tratamento de erro específico de 401 pós-submissão.
            setError("Não foi possível carregar a lista de documentos.");
            toast.error("Erro de comunicação.");
        } finally {
            setLoading(false);
        }
    };
    
    // ⭐️ Efeito: Carregar a listagem ao montar o componente
    useEffect(() => {
        // 🛑 GATILHO: Chamada direta sem delay (agora o atraso está no hook de submissão)
        fetchInstrumentais(); 
    }, [user?.unit_id]); 


    // 🟢 NOVO FLUXO: Criação de Novo Documento
    const handleNewRequerimento = () => {
        // Redireciona para o novo formulário unificado de BE
        navigate(`/cras/${unitName}/beneficios/novo-requerimento`); 
    };

    // Handler para recarregar (necessário para resolver o erro de tipagem anterior)
    const handleRecarregar = () => {
        fetchInstrumentais();
    };

    // Handler para visualizar (Navega para a rota de Detalhe)
    const handleViewDocument = (instrumentalId: number) => {
        // Rota corrigida para o detalhe
        navigate(`/cras/${unitName}/instrumentais/${instrumentalId}/detalhe`);
    };

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'DEFERIDO': return <Badge className="bg-green-600 hover:bg-green-600">DEFERIDO</Badge>;
            case 'INDEFERIDO': return <Badge variant="destructive">INDEFERIDO</Badge>;
            case 'ENVIADO_LOTE': return <Badge variant="secondary" className="bg-blue-200 text-blue-800">Enviado para Lote</Badge>;
            case 'EM_ANDAMENTO': return <Badge variant="secondary"><Clock className="h-3 w-3 mr-1" /> Em Análise</Badge>;
            default: return <Badge variant="outline">{status}</Badge>;
        }
    };


    if (loading) {
        return <div className="text-center p-10"><Loader2 className="h-8 w-8 animate-spin mx-auto text-blue-500" /> <span>Carregando documentação técnica...</span></div>;
    }
    
    if (error) {
        return <div className="text-center p-10 text-red-600">{error}</div>;
    }

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle className="flex justify-between items-center">
                        <FileText className="h-6 w-6 mr-2" /> Consulta de Documentos Técnicos ({unitDisplayName})
                        <div className="space-x-2">
                             <Button onClick={handleRecarregar} variant="outline" size="sm">
                                <SearchIcon className="h-4 w-4 mr-2" /> Recarregar
                            </Button>
                            {/* 🛑 BOTÃO DE CRIAÇÃO (Fluxo BE) */}
                            <Button onClick={handleNewRequerimento} size="sm" className="bg-blue-600 hover:bg-blue-700">
                                <PlusCircle className="h-4 w-4 mr-2" /> Novo Parecer/Requerimento
                            </Button>
                        </div>
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    {instrumentais.length === 0 ? (
                        <p className="text-slate-500">Nenhum Parecer ou Relatório encontrado para esta unidade.</p>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>ID</TableHead>
                                    <TableHead>Data</TableHead>
                                    <TableHead>Tipo</TableHead>
                                    <TableHead>Assunto</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Servidor</TableHead>
                                    <TableHead className="text-right">Ações</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {instrumentais.map((doc) => (
                                    <TableRow key={doc.id}>
                                        <TableCell className="font-medium">{doc.id}</TableCell>
                                        <TableCell>{new Date(doc.data_instrumental).toLocaleDateString('pt-BR')}</TableCell>
                                        <TableCell>{doc.tipo_instrumental}</TableCell>
                                        <TableCell>{doc.assunto || 'N/A'}</TableCell>
                                        <TableCell>{getStatusBadge(doc.parecer_status)}</TableCell>
                                        <TableCell>{doc.servidor_nome}</TableCell>
                                        <TableCell className="text-right">
                                            <Button onClick={() => handleViewDocument(doc.id)} variant="link" size="sm">
                                                Ver Documento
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