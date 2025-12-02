// frontend/src/components/Cras/TimelineProcesso.tsx

import React from 'react';
import { FileText, CheckCircle, Clock, DollarSign, Send, XCircle, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

// ⭐️ TIPAGEM CORRIGIDA: Incluído INDEFERIMENTO e is_current ⭐️
interface HistoricoEvento {
    id: number;
    fase: 'REQUERIMENTO' | 'ANALISE' | 'LOTE' | 'PAGAMENTO' | 'RECEBIDO_SETOR' | 'INDEFERIMENTO';
    data_acao: string;
    responsavel_nome: string;
    detalhes?: string | object; // Mantemos como string | object para máxima segurança/compatibilidade
    is_current: boolean; // Flag do backend para o status mais recente
}

interface TimelineProcessoProps {
    eventos: HistoricoEvento[];
}

// Mapeamento de Fases para Ícones e Cores
const phaseMap = {
    REQUERIMENTO: { icon: FileText, color: 'text-blue-500', title: 'Requerimento Registrado' },
    ANALISE: { icon: CheckCircle, color: 'text-yellow-600', title: 'Parecer Aprovado/Deferido' },
    LOTE: { icon: Send, color: 'text-purple-600', title: 'Processo Incluído no Lote' },
    RECEBIDO_SETOR: { icon: Clock, color: 'text-indigo-600', title: 'Recebido no Setor de Pagamento' },
    PAGAMENTO: { icon: DollarSign, color: 'text-green-600', title: 'Pagamento Concluído' },
    INDEFERIMENTO: { icon: XCircle, color: 'text-red-600', title: 'Processo Indeferido/Negado' }, // NOVO
};

export const TimelineProcesso: React.FC<TimelineProcessoProps> = ({ eventos }) => {
    
    if (!eventos || eventos.length === 0) {
        return <p className="text-sm text-slate-500 italic p-4">Nenhum histórico de rastreamento encontrado para este processo.</p>;
    }

    return (
        <Card className="shadow-none border-t border-slate-200 pt-4">
            <CardHeader className="py-2">
                <CardTitle className="text-xl flex items-center gap-2 text-slate-700">
                    <AlertTriangle className="h-5 w-5 text-yellow-500"/> Rastreamento do Fluxo (Timeline)
                </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
                <ol className="relative border-s border-gray-200 dark:border-gray-700 ml-4 pl-4">                  
                    {eventos.map((evento, index) => {
                        const phaseInfo = phaseMap[evento.fase] || { icon: Clock, color: 'text-gray-500', title: evento.fase };
                        const IconComponent = phaseInfo.icon;
                        
                        // Estilos para o ponto atual (is_current=true)
                        const isCurrentStyle = evento.is_current 
                            ? `ring-4 ring-current ${phaseInfo.color} border-current border-2` // Anel e Borda colorida
                            : 'bg-gray-100 dark:bg-gray-700'; // Estilo normal
                        
                        // Cor do ícone
                        const iconColor = evento.is_current ? 'text-white' : phaseInfo.color;
                        
                        // 🚀 CORREÇÃO CRÍTICA (BUG #2): Garante que detalhes é sempre uma string renderizável
                        let detalhesDisplay: string = '';
                        if (evento.detalhes) {
                            if (typeof evento.detalhes === 'object') {
                                // Se o backend não conseguiu serializar, fazemos uma serialização segura
                                detalhesDisplay = JSON.stringify(evento.detalhes);
                            } else {
                                detalhesDisplay = String(evento.detalhes);
                            }
                        }

                        return (
                            <li key={evento.id} className="mb-8 ms-6">
                                <span className={`absolute flex items-center justify-center w-6 h-6 rounded-full -start-3 ring-8 ring-white dark:ring-gray-900 ${isCurrentStyle}`}>
                                    <IconComponent className={`h-4 w-4 ${iconColor}`} />
                                </span>
                                <h3 className={`flex items-center mb-1 text-lg font-semibold ${evento.is_current ? phaseInfo.color : 'text-gray-900'} dark:text-white`}>
                                    {phaseInfo.title}
                                    {evento.is_current && <span className={`bg-current text-white text-sm font-medium me-2 px-2.5 py-0.5 rounded ${phaseInfo.color.replace('text', 'bg')} ms-3`}>ATUAL</span>}
                                </h3>
                                <time className="block mb-2 text-sm font-normal leading-none text-gray-400 dark:text-gray-500">
                                    Data: **{new Date(evento.data_acao).toLocaleDateString('pt-BR')}**
                                </time>
                                <p className="mb-4 text-base font-normal text-gray-500 dark:text-gray-400">
                                    Responsável: **{evento.responsavel_nome}**
                                    {/* AQUI ESTÁ A LINHA CORRIGIDA */}
                                    {detalhesDisplay && <span className="block italic text-sm mt-1">Detalhe: {detalhesDisplay}</span>}
                                </p>
                            </li>
                        );
                    })}
                </ol>
            </CardContent>
        </Card>
    );
};