// frontend/src/components/Cras/ChecklistDocumentos.tsx

import React from 'react';
import { FileText, CheckCircle, XCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

// ⭐️ TIPAGEM: Recebe o estado de marcação dos auxílios diretamente do formulário BE
interface ChecklistProps {
    auxilioNatalidade: { [key: string]: boolean };
    auxilioVulnerabilidade: { [key: string]: boolean };
    auxilioCalamidade: { [key: string]: boolean };
}

// ⭐️ REGRAS DE DOCUMENTAÇÃO (MVP - Codificado no Frontend) ⭐️
// Define a lista de documentos necessários para CADA TIPO de benefício específico.
const DOCUMENTOS_REGRAS = {
    // Auxílio Natalidade
    kit_enxoval: ["RG/CPF da Requerente", "Comprovante de Residência","Folha Resumo CADUNICO", "Cartão de Pré-natal", "Certidão de Nascimento (após o parto)"],
    pecunia_custo_enxoval: ["RG/CPF da Requerente", "Comprovante de Residência", "Folha Resumo CADUNICO", "Cartão de Pré-natal", "Certidão de Nascimento (após o parto)"],

    // Auxílio Vulnerabilidade Temporária
    ajuda_de_custo: ["RG/CPF","Comprovante de Residência", "Folha Resumo CADUNICO", "Nº Agencia e Contra Bancária"],
    itens_necessidades_basicas: ["RG/CPF", "Comprovante de Renda", "Comprovante de Residência", "Laudo/Encaminhamento do Técnico"],
    aluguel_social: ["RG/CPF","Comprovante de Residência", "Folha Resumo CADUNICO", "Nº Agencia e Contra Bancária"],

    // Auxílio Calamidade
    beneficios_materiais: ["RG/CPF", "Comprovante de Residência", "Boletim de Ocorrência/Defesa Civil"],
};

export const ChecklistDocumentos: React.FC<ChecklistProps> = ({ auxilioNatalidade, auxilioVulnerabilidade, auxilioCalamidade }) => {
    
    // 1. Identificar quais benefícios estão MARCADO/SOLICITADOS
    const beneficiosMarcados = {
        ...auxilioNatalidade,
        ...auxilioVulnerabilidade,
        ...auxilioCalamidade,
    };

    let documentosNecessarios: string[] = [];

    // 2. Coletar documentos com base nos benefícios marcados
    Object.entries(beneficiosMarcados).forEach(([key, isMarked]) => {
        if (isMarked && DOCUMENTOS_REGRAS[key as keyof typeof DOCUMENTOS_REGRAS]) {
            // Adiciona documentos da regra, removendo duplicatas ao longo do processo
            documentosNecessarios = Array.from(new Set([
                ...documentosNecessarios,
                ...DOCUMENTOS_REGRAS[key as keyof typeof DOCUMENTOS_REGRAS],
            ]));
        }
    });

    // Se nenhum benefício foi marcado, não exibe o checklist
    if (documentosNecessarios.length === 0) {
        return <p className="text-sm text-slate-500 italic p-4">Marque um benefício para visualizar a documentação necessária.</p>;
    }


    return (
        <Card className="bg-white shadow-lg">
            <CardHeader>
                <CardTitle className="text-xl flex items-center gap-2 text-blue-700">
                    <FileText className="h-5 w-5"/> Checklist de Documentação Necessária
                </CardTitle>
                <p className="text-sm text-slate-500">Documentos exigidos baseados nos auxílios solicitados.</p>
            </CardHeader>
            <CardContent>
                <ul className="space-y-2">
                    {documentosNecessarios.map((doc, index) => (
                        <li key={index} className="flex items-center gap-3">
                            {/* O status é sempre 'PENDENTE' nesta versão, pois não estamos checando anexo */}
                            <XCircle className="h-4 w-4 text-orange-500 flex-shrink-0"/>
                            <span className="text-sm">{doc}</span>
                        </li>
                    ))}
                </ul>
            </CardContent>
        </Card>
    );
};