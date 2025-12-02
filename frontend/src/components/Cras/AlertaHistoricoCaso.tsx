// frontend/src/components/Cras/AlertaHistoricoCaso.tsx
import React, { useState } from 'react';
import { History, FileText, Calendar, ChevronDown, ChevronUp, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
// 🛑 IMPORTAÇÃO DE SEPARATOR REMOVIDA PARA RESOLVER O ERRO 🛑


// 🛑 Tipagem alinhada com a API e InstrumentalDetalhe.tsx 🛑
interface HistoricoCaso {
    id: number;
    caso_id: number;
    data_instrumental: string;
    tipo_instrumental: string;
    parecer_status: string;
    servidor_nome: string;
}

interface AlertaHistoricoCasoProps {
    instrumentalIdAtual: string; // ID do parecer que está sendo visualizado atualmente
    historico: HistoricoCaso[]; // Lista de pareceres antigos
    unitName: string; // Nome da unidade para navegação
}

export const AlertaHistoricoCaso: React.FC<AlertaHistoricoCasoProps> = ({ instrumentalIdAtual, historico, unitName }) => {
    
    const [isExpanded, setIsExpanded] = useState(false);
    
    if (historico.length === 0) {
        return null;
    }

    const handleOpenDocument = (id: number) => {
        // Abre o parecer antigo em uma nova aba para permitir a comparação lado a lado
        window.open(`/cras/${unitName}/instrumentais/${id}`, '_blank');
    };

    const totalPareceres = historico.length;
    // O primeiro é o mais recente, pois a API ordena DESC (Conforme lógica do Backend)
    const ultimoParecer = historico[0]; 

    return (
        <Card className="border-l-4 border-yellow-500 bg-yellow-50 shadow-md">
            <CardContent className="p-4 space-y-3">
                <div className="flex justify-between items-center">
                    <div className="flex items-center space-x-3">
                        <AlertTriangle className="h-6 w-6 text-yellow-600 flex-shrink-0" />
                        <span className="text-sm font-semibold text-yellow-800">
                            **ALERTA DE REINCIDÊNCIA**: {totalPareceres} Parecer(es) Anterior(es) encontrado(s) para este caso.
                        </span>
                    </div>
                    
                    <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => setIsExpanded(!isExpanded)}
                        className="text-yellow-700 hover:bg-yellow-100"
                    >
                        {isExpanded ? 
                            <><ChevronUp className="h-4 w-4 mr-2" /> Ocultar Histórico</> : 
                            <><ChevronDown className="h-4 w-4 mr-2" /> Detalhes</>
                        }
                    </Button>
                </div>

                {isExpanded && (
                    <div className="pt-3">
                        {/* 🛑 SUBSTITUIÇÃO DO SEPARATOR POR HR ESTILIZADO 🛑 */}
                        <hr className="bg-yellow-200 mb-4 border-0 h-px" /> 
                        
                        <h4 className="text-md font-bold mb-3 flex items-center gap-2 text-yellow-800">
                            <History className="h-4 w-4"/> Últimos Registros ({totalPareceres} total)
                        </h4>
                        
                        <div className="space-y-4 max-h-60 overflow-y-auto pr-2">
                            {historico.map((doc, index) => (
                                <div key={doc.id} className="p-3 border border-yellow-200 rounded bg-white flex justify-between items-start transition duration-150 ease-in-out hover:shadow-sm">
                                    <div className="space-y-0.5">
                                        <p className="font-semibold text-sm text-slate-800 flex items-center gap-1">
                                            <FileText className="h-4 w-4 text-blue-600"/> {doc.tipo_instrumental} - ID: {doc.id}
                                        </p>
                                        <p className="text-xs text-slate-500 flex items-center gap-1">
                                            <Calendar className="h-3 w-3"/> Data: **{new Date(doc.data_instrumental).toLocaleDateString('pt-BR')}** - {doc.parecer_status}
                                        </p>
                                        <p className="text-xs text-slate-500">Técnico(a): {doc.servidor_nome}</p>
                                    </div>
                                    <Button 
                                        onClick={() => handleOpenDocument(doc.id)}
                                        variant="outline" 
                                        size="sm"
                                        className="text-xs border-yellow-500 text-yellow-700 hover:bg-yellow-100"
                                    >
                                        Comparar
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
};