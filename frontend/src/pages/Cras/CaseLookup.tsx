// frontend/src/pages/Cras/CaseLookup.tsx

import React, { useState, useCallback, useEffect } from 'react';
import { useFormContext } from 'react-hook-form';
import { Loader2, Search, CheckCircle } from 'lucide-react';
import { toast } from 'react-toastify';

// Importações de UI 
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

// Importações de Lógica
import { searchCasosBuscaRapida, CasoBuscaRapida } from '../../services/api'; 
import useDebounce from '../../hooks/useDebounce'; 


interface CaseLookupProps {
    name: string; 
    label: string;
    onCaseSelected: (caso: CasoBuscaRapida | null) => void;
    caseIdFieldName: string; 
}


export default function CaseLookup({ name, label, onCaseSelected, caseIdFieldName }: CaseLookupProps) {
    const { watch, setValue } = useFormContext(); 
    const [searchTerm, setSearchTerm] = useState('');
    const [results, setResults] = useState<CasoBuscaRapida[]>([]);
    const [loading, setLoading] = useState(false);
    
    const currentCaseId = watch(caseIdFieldName);
    
    const debouncedSearchTerm = useDebounce(searchTerm, 500); 

    const fetchCases = useCallback(async (query: string) => {
        if (query.length < 3) {
            setResults([]);
            setLoading(false);
            return;
        }

        setLoading(true);
        try {
            // 🛑 CORREÇÃO FINAL: A API é corrigida para retornar Promise<CasoBuscaRapida[]>.
            // Recebemos 'data' como array e removemos o cast inseguro.
            const data: CasoBuscaRapida[] = await searchCasosBuscaRapida(query);
            
            // Garantindo que 'data' é um array para setar o estado
            setResults(Array.isArray(data) ? data : []); 
            
        } catch (error) {
            console.error("Erro na busca rápida:", error);
            toast.error("Falha na busca de prontuários.");
            setResults([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (debouncedSearchTerm && !currentCaseId) { // Só busca se não houver caso já vinculado
            fetchCases(debouncedSearchTerm);
        } else if (!debouncedSearchTerm) {
            setResults([]);
        }
    }, [debouncedSearchTerm, fetchCases, currentCaseId]);


    const handleSelectCase = (caso: CasoBuscaRapida) => {
        setValue(caseIdFieldName, caso.id, { shouldValidate: true });
        onCaseSelected(caso);
        setSearchTerm('');
        setResults([]);
        toast.success(`Prontuário ${caso.id} vinculado.`);
    };

    const handleRemoveCase = () => {
        setValue(caseIdFieldName, null, { shouldValidate: true });
        onCaseSelected(null);
        setSearchTerm('');
        setResults([]);
        toast.info("Vínculo do prontuário removido.");
    };


    return (
        <div className="relative space-y-2">
            <Label htmlFor={name}>{label}</Label>
            
            {currentCaseId ? (
                <div className="flex items-center justify-between p-2 border border-green-400 bg-green-50 rounded">
                    <div className="flex items-center space-x-2">
                        <CheckCircle className="h-5 w-5 text-green-600" />
                        <span className="font-semibold text-green-800">
                            Prontuário Vinculado ID: {currentCaseId}
                        </span>
                    </div>
                    <Button onClick={handleRemoveCase} variant="destructive" size="sm">
                        Remover Vínculo
                    </Button>
                </div>
            ) : (
                <>
                    <div className="relative">
                        <Input
                            id={name}
                            type="text"
                            placeholder="Busque por Nome, CPF, NIS ou ID..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pr-10"
                        />
                        {loading && (
                            <Loader2 className="h-5 w-5 absolute right-3 top-2.5 animate-spin text-blue-500" />
                        )}
                        {!loading && searchTerm.length < 3 && searchTerm.length > 0 && (
                            <Search className="h-5 w-5 absolute right-3 top-2.5 text-slate-400" />
                        )}
                    </div>

                    {results.length > 0 && (
                        <div className="absolute z-10 w-full bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto">
                            {results.map((caso) => (
                                <div
                                    key={caso.id}
                                    className="p-3 border-b cursor-pointer hover:bg-slate-100 transition-colors"
                                    onClick={() => handleSelectCase(caso)}
                                >
                                    <p className="font-semibold">{caso.nome} (ID: {caso.id})</p>
                                    <p className="text-xs text-slate-500">CPF: {caso.cpf || 'N/A'} | NIS: {caso.nis || 'N/A'}</p>
                                </div>
                            ))}
                        </div>
                    )}
                    {debouncedSearchTerm.length >= 3 && !loading && results.length === 0 && (
                        <p className="p-3 text-sm text-red-500 bg-red-50 border border-red-200 rounded">Nenhum prontuário encontrado.</p>
                    )}
                </>
            )}
        </div>
    );
}