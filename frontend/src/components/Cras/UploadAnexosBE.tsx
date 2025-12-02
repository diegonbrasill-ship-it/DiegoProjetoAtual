// frontend/src/components/Cras/UploadAnexosBE.tsx
import React, { useState, useCallback } from 'react';
import { Upload, Trash2, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';

// Tipagem local para um anexo (com metadados)
export interface AnexoLocal {
    file: File;
    id: string; // ID temporário para o React
    categoria: string;
}

interface UploadAnexosBEProps {
    // Callback para que o componente pai (RequerimentoBE) saiba quais arquivos foram selecionados
    onFilesChange: (files: AnexoLocal[]) => void;
}

// Categorias padrão para Anexos (Estrutura SUAS)
const CATEGORIAS_ANEXO = [
    { value: 'IDENTIFICACAO', label: '1 - Identificação (RG, CPF)' },
    { value: 'RESIDENCIA', label: '2 - Comprovante de Residência' },
    { value: 'SAUDE', label: '3 - Atestados/Laudos Médicos/Saúde' },
    { value: 'RENDA', label: '4 - Comprovante de Renda' },
    { value: 'REQUERIMENTO', label: '5 - Requerimento Assinado/Protocolo' },
    { value: 'OUTROS', label: '6 - Outros Documentos' },
];

export const UploadAnexosBE: React.FC<UploadAnexosBEProps> = ({ onFilesChange }) => {
    const [anexos, setAnexos] = useState<AnexoLocal[]>([]);
    
    // 1. Função de Adição de Arquivos
    const handleFileSelect = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files || []);
        
        const novosAnexos: AnexoLocal[] = files.map(file => ({
            file,
            id: file.name + '-' + Date.now(), // ID temporário
            categoria: 'OUTROS', // Categoria padrão
        }));

        const listaAtualizada = [...anexos, ...novosAnexos];
        setAnexos(listaAtualizada);
        onFilesChange(listaAtualizada); // Notifica o componente pai
        
        // Limpa o input para permitir selecionar o mesmo arquivo novamente, se necessário
        event.target.value = ''; 
    }, [anexos, onFilesChange]);

    // 2. Função de Remoção de Arquivos
    const handleRemoveAnexo = useCallback((id: string) => {
        const listaAtualizada = anexos.filter(a => a.id !== id);
        setAnexos(listaAtualizada);
        onFilesChange(listaAtualizada); // Notifica o componente pai
    }, [anexos, onFilesChange]);

    // 3. Função de Atualização da Categoria
    const handleCategoryChange = useCallback((id: string, categoria: string) => {
        const listaAtualizada = anexos.map(a => a.id === id ? { ...a, categoria } : a);
        setAnexos(listaAtualizada);
        onFilesChange(listaAtualizada); // Notifica o componente pai
    }, [anexos, onFilesChange]);
    
    return (
        <div className="space-y-4">
            <div className="flex items-center space-x-4">
                <Input 
                    id="file-upload"
                    type="file"
                    multiple
                    onChange={handleFileSelect}
                    className="flex-1 hidden" // Esconde o input e usa o botão customizado
                />
                <Label htmlFor="file-upload" className="text-sm font-medium cursor-pointer">
                    <Button type="button" variant="secondary" asChild>
                        <span className="flex items-center"><Upload className="h-4 w-4 mr-2" /> Selecionar Arquivos</span>
                    </Button>
                </Label>
                {anexos.length > 0 && (
                    <span className="text-sm text-slate-500">{anexos.length} arquivo(s) pronto(s) para envio.</span>
                )}
            </div>

            {anexos.length > 0 && (
                <div className="border border-dashed border-gray-300 p-4 rounded-md space-y-3 bg-gray-50">
                    <p className="text-sm font-semibold text-slate-700 flex items-center gap-2 border-b pb-2">
                        <FileText className="h-4 w-4"/> **Lista de Documentos a Enviar**
                    </p>
                    
                    {anexos.map(anexo => (
                        <div key={anexo.id} className="flex items-center justify-between py-2 border-b last:border-b-0">
                            <div className="flex items-center space-x-3 flex-1 min-w-0">
                                <span className="text-sm font-medium text-slate-800 truncate min-w-0">{anexo.file.name}</span>
                                <span className="text-xs text-gray-400">({(anexo.file.size / 1024 / 1024).toFixed(2)} MB)</span>
                            </div>
                            
                            <div className="flex items-center space-x-3 ml-4">
                                {/* Seleção de Categoria */}
                                <Select 
                                    onValueChange={(value) => handleCategoryChange(anexo.id, value)} 
                                    value={anexo.categoria}
                                >
                                    <SelectTrigger className="w-[250px] h-9 text-sm">
                                        <SelectValue placeholder="Categorizar..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {CATEGORIAS_ANEXO.map(cat => (
                                            <SelectItem key={cat.value} value={cat.value}>
                                                {cat.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                
                                <Button 
                                    type="button" 
                                    variant="ghost" 
                                    size="icon" 
                                    onClick={() => handleRemoveAnexo(anexo.id)}
                                    className="text-red-500 hover:text-red-700 h-9 w-9"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};