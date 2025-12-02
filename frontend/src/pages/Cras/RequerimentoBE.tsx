// frontend/src/pages/Cras/RequerimentoBE.tsx 

import React from "react"; 
import { Controller, SubmitHandler, FieldValues, FormProvider } from "react-hook-form"; 
import { Loader2, FileText, Save, Eraser, User, DollarSign, Paperclip, Zap } from "lucide-react"; 
import { toast } from "react-toastify";

// Importações de UI 
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card"; 
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";

// Importações de Lógica (AGORA DO HOOK)
import { useRequerimentoBE } from '@/hooks/useRequerimentoBE'; 
import CaseLookup from './CaseLookup'; 
import { ChecklistDocumentos } from '../../components/Cras/ChecklistDocumentos'; 
import { UploadAnexosBE } from '@/components/Cras/UploadAnexosBE'; 

// 🛑 CONSTANTE: Usada apenas para renderização visual do Select (manter localmente para o Select)
const STATUS_PARECER = ["DEFERIDO", "INDEFERIDO", "EM_ANDAMENTO"]; 

export default function RequerimentoBE() {
    // 🛑 CONSUMO DO HOOK: Todas as variáveis de estado e funções de domínio vêm daqui.
    const { 
        methods, isEditMode, isLoadingData, isSubmitting, isAnaliseLoading, 
        resultadoAnalise, parecerStatus, casoId, handleFilesChange, 
        handleCaseSelected, handleAnaliseManual, handleClearForm, onSubmit 
    } = useRequerimentoBE();

    // Desestruturação de RHF
    const { watch, register, control, formState: { errors } } = methods;
    const { auxilioNatalidade, auxilioVulnerabilidade, auxilioCalamidade } = {
        auxilioNatalidade: watch('auxilio_natalidade'),
        auxilioVulnerabilidade: watch('auxilio_vulnerabilidade'),
        auxilioCalamidade: watch('auxilio_calamidade'),
    };
    
    // 🚀 RENDERIZADOR IA (Implementação Completa e Limpa)
    const renderAnalisePainel = () => {
        
        const currentRenda = (watch('rendaTotal') as number) || 0;
        const currentMembros = (watch('membrosFamilia') as number) || 0;
        const currentValor = (watch('valor_concessao') as number) || 0;
        const isReadyForAnalysis = currentRenda > 0 && currentMembros > 0 && currentValor > 0;

        // Função auxiliar para normalizar o status (deve estar no hook/service, mas repetido aqui para consistência visual do painel)
        const normalizeStatus = (raw?: string | null): string => {
            if (!raw) return "";
            const noDiacritics = raw?.normalize?.("NFD").replace(/\p{Diacritic}/gu, "") ?? raw;
            return String(noDiacritics).trim().toUpperCase();
        };
        
        return (
            <div className="space-y-3">
                {/* Painel de processamento */}
                {isAnaliseLoading && (
                    <div className="p-4 bg-gray-50 border border-gray-200 rounded flex items-center space-x-2">
                        <Loader2 className="h-5 w-5 animate-spin text-blue-500" />
                        <span className="text-sm text-gray-600">Executando Análise Algorítmica...</span>
                    </div>
                )}
                
                {/* Resultado da análise (Consome estado do hook) */}
                {!isAnaliseLoading && resultadoAnalise && (
                    (() => {
                        const rawStatus = resultadoAnalise.status_elegibilidade;
                        const normalized = normalizeStatus(rawStatus);
                        const { pontuacao_risco, justificativa_algoritmo } = resultadoAnalise;

                        const baseStyle = "p-4 rounded shadow-md";
                        let colorClass = "bg-red-100 border-red-500 text-red-800";
                        let statusLabel = "INADEQUADO"; 

                        if (normalized === 'ELEGIVEL') {
                            colorClass = "bg-green-100 border-green-500 text-green-800";
                            statusLabel = "ELEGÍVEL";
                        } else if (normalized === 'ALERTA') {
                            colorClass = "bg-yellow-100 border-yellow-500 text-yellow-800";
                            statusLabel = "ALERTA (Análise Detalhada)";
                        }

                        return (
                            <div className={`${baseStyle} ${colorClass} border-l-4`}>
                                <h4 className="font-bold text-lg flex items-center space-x-2">
                                    <Zap className="h-5 w-5"/> <span>Sugestão Algorítmica: {statusLabel}</span>
                                </h4>
                                <p className="text-sm mt-1">Pontuação de Risco/Vulnerabilidade: <strong>{pontuacao_risco}/100</strong></p>
                                <p className="text-xs italic mt-2">Justificativa: {justificativa_algoritmo}</p>
                                <p className="text-xs mt-2"><strong>Observação:</strong> Esta sugestão é apenas orientação — a decisão final cabe ao técnico.</p>
                            </div>
                        );
                    })()
                )}

                {/* Botão manual para executar a análise (consome a callback do hook) */}
                <div className="pt-2">
                    <Button 
                        type="button" 
                        onClick={handleAnaliseManual} 
                        disabled={isAnaliseLoading || !isReadyForAnalysis}
                        variant="secondary"
                        className="w-full"
                    >
                        {isAnaliseLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Zap className="mr-2 h-4 w-4" />}
                        {isAnaliseLoading ? 'Executando Análise de Elegibilidade' : 'Executar Análise Algorítmica (Manual)'}
                    </Button>
                </div>
            </div>
        );
    };


    if (isLoadingData) {
        return <div className="text-center p-10"><Loader2 className="h-8 w-8 animate-spin mx-auto text-blue-500" /> <span>Carregando dados do documento para edição...</span></div>;
    }


    return (
        <div className="space-y-6">
            <FormProvider {...methods}> 
                <form onSubmit={methods.handleSubmit(onSubmit as SubmitHandler<FieldValues>)} className="space-y-8"> 
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-2xl flex items-center gap-2">
                                <FileText className="h-6 w-6"/> {isEditMode ? `Editar Parecer #${watch('caso_id')}` : `Novo Requerimento e Parecer`} 
                            </CardTitle>
                            <p className="text-sm text-slate-500">Formulário em conformidade com a Resolução CMAS. Unifica Requerimento e Análise Social/Financeira.</p>
                        </CardHeader>
                        <CardContent>
                            
                            {/* 1. DADOS DO REQUERENTE (Com lógica de bloqueio revisada) */}
                            <div className="space-y-4 border-b pb-4">
                                <h3 className="text-lg font-semibold flex items-center gap-2 text-blue-700">
                                    <User className="h-5 w-5"/> Dados do Requerente
                                </h3>
                                <div className="grid md:grid-cols-4 gap-4">
                                    
                                    <div className="col-span-4">
                                        <CaseLookup 
                                            name="prontuario_lookup"
                                            label="BUSCA DE PRONTUÁRIO (Vínculo)"
                                            onCaseSelected={handleCaseSelected}
                                            caseIdFieldName="caso_id" 
                                        />
                                        {errors.caso_id && <p className="text-sm text-red-500 mt-1">{errors.caso_id.message}</p>}
                                    </div>
                                    <div className="space-y-2 col-span-2">
                                        <Label htmlFor="requerente_nome">Nome Completo</Label>
                                        <Input 
                                            id="requerente_nome" 
                                            {...register('requerente_nome')} 
                                            // 🛑 BLOQUEIO MANTIDO: NOME deve vir do prontuário raiz e ser imutável
                                            readOnly={!!casoId} 
                                            className={casoId ? "bg-gray-100" : ""}
                                            value={watch('requerente_nome') || ''} 
                                        />
                                        {errors.requerente_nome && <p className="text-sm text-red-500">{errors.requerente_nome.message}</p>}
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="dn">Data de Nascimento (DN)</Label>
                                        <Input 
                                            id="dn" 
                                            type="date" 
                                            {...register('dn')} 
                                            // 🛑 DN CORRIGIDA: SEM BLOQUEIO. Editável para ajuste (Fonte de dados fraca).
                                            readOnly={false} 
                                            className={casoId ? "bg-yellow-50" : ""}
                                            value={watch('dn') || ''}
                                        /> 
                                        {errors.dn && <p className="text-sm text-red-500">{errors.dn.message}</p>}
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="rg">RG</Label>
                                        <Input 
                                            id="rg" 
                                            {...register('rg')} 
                                            // 🛑 RG CORRIGIDO: SEM BLOQUEIO. Editável para preenchimento.
                                            readOnly={false} 
                                            className={casoId ? "bg-yellow-50" : ""}
                                            value={watch('rg') || ''}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="cpf">CPF</Label>
                                        <Input 
                                            id="cpf" 
                                            {...register('cpf')} 
                                            placeholder="000.000.000-00" 
                                            // 🛑 CPF CORRIGIDO: SEM BLOQUEIO. Editável para preenchimento.
                                            readOnly={false} 
                                            className={casoId ? "bg-yellow-50" : ""}
                                            value={watch('cpf') || ''}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="nis">NIS</Label>
                                        <Input 
                                            id="nis" 
                                            {...register('nis')} 
                                            placeholder="000.00000.00-0" 
                                            // 🛑 BLOQUEIO MANTIDO: NIS é um identificador central e deve ser tratado como dado mestre
                                            readOnly={!!casoId} 
                                            className={casoId ? "bg-gray-100" : ""}
                                            value={watch('nis') || ''}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="telefone">Telefone</Label>
                                        {/* Telefone não é dado mestre e pode variar, mantido editável. */}
                                        <Input id="telefone" {...register('telefone')} value={watch('telefone') || ''} />
                                    </div>
                                    <div className="space-y-2 col-span-4">
                                        <Label htmlFor="endereco_completo">Endereço Completo</Label>
                                        {/* Endereço é mantido editável. */}
                                        <Input id="endereco_completo" {...register('endereco_completo')} value={watch('endereco_completo') || ''} />
                                        {errors.endereco_completo && <p className="text-sm text-red-500">{errors.endereco_completo.message}</p>}
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="bairro">Bairro</Label>
                                        {/* Bairro é mantido editável. */}
                                        <Input id="bairro" {...register('bairro')} value={watch('bairro') || ''} />
                                    </div>
                                    <div className="space-y-2 col-span-2">
                                        <Label htmlFor="ponto_referencia">Ponto de Referência</Label>
                                        {/* Ponto de Referência é mantido editável. */}
                                        <Input id="ponto_referencia" {...register('ponto_referencia')} value={watch('ponto_referencia') || ''} />
                                    </div>
                                    <div className="flex items-center space-x-2">
                                        <Controller
                                            name="familia_possui_cadastro"
                                            control={control}
                                            render={({ field }) => (
                                                <input id="familia_possui_cadastro" type="checkbox" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} className="h-4 w-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500" />
                                            )}
                                        />
                                        <Label htmlFor="familia_possui_cadastro">Família possui cadastro no CRAS</Label>
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="data_solicitacao">Data da Solicitação</Label>
                                        <Input id="data_solicitacao" type="date" {...register('data_solicitacao')} value={watch('data_solicitacao') || ''} />
                                        {errors.data_solicitacao && <p className="text-sm text-red-500">{errors.data_solicitacao.message}</p>}
                                    </div>
                                </div>
                            </div>
                            
                            {/* DADOS PARA ANÁLISE ELEGIBILIDADE (IA) */}
                             <div className="space-y-4 border-b pb-4 pt-4">
                                <h3 className="text-lg font-semibold flex items-center gap-2 text-indigo-700">
                                    <Zap className="h-5 w-5"/> Análise de Vulnerabilidade (Para o Algoritmo)
                                </h3>
                                <div className="grid md:grid-cols-4 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="rendaTotal">Renda Total Familiar (R$)</Label>
                                        <Controller
                                            name="rendaTotal"
                                            control={control}
                                            render={({ field }) => (
                                                <Input id="rendaTotal" type="number" step="0.01" 
                                                    value={field.value === 0 ? '' : field.value}
                                                    onChange={e => { const value = parseFloat(e.target.value); field.onChange(isNaN(value) ? 0 : value); }} />
                                            )}
                                        />
                                        {errors.rendaTotal && <p className="text-sm text-red-500">{errors.rendaTotal.message}</p>}
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="membrosFamilia">Nº de Membros</Label>
                                        <Controller
                                            name="membrosFamilia"
                                            control={control}
                                            render={({ field }) => (
                                                <Input id="membrosFamilia" type="number" placeholder="1"
                                                    value={field.value === 0 ? '' : field.value}
                                                    onChange={e => { const value = parseInt(e.target.value); field.onChange(isNaN(value) ? 1 : value); }} />
                                            )}
                                        />
                                        {errors.membrosFamilia && <p className="text-sm text-red-500">{errors.membrosFamilia.message}</p>}
                                    </div>
                                    <div className="space-y-2 p-2 bg-gray-100 rounded col-span-2">
                                        <Label className="text-sm text-slate-600">Renda Per Capita Sugerida</Label>
                                        <p className="font-bold text-lg text-blue-700">
                                            R$ {(((watch('rendaTotal') as number) || 0) / ((watch('membrosFamilia') as number) || 1)).toFixed(2).replace('.', ',')}
                                        </p>
                                    </div>
                                </div>
                                
                                {renderAnalisePainel()}
                                
                            </div>

                            {/* 2. AUXÍLIOS SOLICITADOS */}
                            <div className="space-y-4 border-b pb-4">
                                <h3 className="text-lg font-semibold flex items-center gap-2 text-red-700">
                                    <DollarSign className="h-5 w-5"/> Benefício Solicitado (Resolução 015/2019-CMAS)
                                </h3>
                                <p className="text-sm text-slate-500">Marque as opções conforme o documento de requerimento do usuário.</p>
                                
                                <ChecklistDocumentos 
                                    auxilioNatalidade={auxilioNatalidade}
                                    auxilioVulnerabilidade={auxilioVulnerabilidade}
                                    auxilioCalamidade={auxilioCalamidade}
                                />
                                
                                {/* I - Auxílio Natalidade */}
                                <div className="border p-3 rounded space-y-2 bg-gray-50">
                                    <h4 className="font-semibold text-sm">I – Auxílio Natalidade (Art. 4º)</h4>
                                    <div className="flex flex-wrap gap-4">
                                        <Controller name="auxilio_natalidade.kit_enxoval" control={control} render={({ field }) => (
                                            <div className="flex items-center space-x-2"><input type="checkbox" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} id="kit_enxoval" className="h-4 w-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500" /><Label htmlFor="kit_enxoval">Kit Enxoval</Label></div>
                                        )}/>
                                        <Controller name="auxilio_natalidade.pecunia_custo_enxoval" control={control} render={({ field }) => (
                                            <div className="flex items-center space-x-2"><input type="checkbox" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} id="pecunia_custo_enxoval" className="h-4 w-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500" /><Label htmlFor="pecunia_custo_enxoval">Pecúnia referente ao custo do enxoval</Label></div>
                                        )}/>
                                    </div>
                                </div>

                                {/* II – Auxílio para Vulnerabilidade Temporária */}
                                <div className="border p-3 rounded space-y-2 bg-gray-50">
                                    <h4 className="font-semibold text-sm">II – Auxílio para situação de Vulnerabilidade Temporária (Art. 14)</h4>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                                        <Controller name="auxilio_vulnerabilidade.ajuda_de_custo" control={control} render={({ field }) => (
                                            <div className="flex items-center space-x-2"><input type="checkbox" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} id="ajuda_de_custo" className="h-4 w-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500" /><Label htmlFor="ajuda_de_custo">Ajuda de Custo</Label></div>
                                        )}/>
                                        <Controller name="auxilio_vulnerabilidade.itens_necessidades_basicas" control={control} render={({ field }) => (
                                            <div className="flex items-center space-x-2"><input type="checkbox" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} id="itens_necessidades_basicas" className="h-4 w-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500" /><Label htmlFor="itens_necessidades_basicas">Itens de necessidades básicas</Label></div>
                                        )}/>
                                        <Controller name="auxilio_vulnerabilidade.aluguel_social" control={control} render={({ field }) => (
                                            <div className="flex items-center space-x-2"><input type="checkbox" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} id="aluguel_social" className="h-4 w-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500" /><Label htmlFor="aluguel_social">Aluguel Social</Label></div>
                                        )}/>
                                        <Controller name="auxilio_vulnerabilidade.documentacao_civil" control={control} render={({ field }) => (
                                            <div className="flex items-center space-x-2"><input type="checkbox" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} id="documentacao_civil" className="h-4 w-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500" /><Label htmlFor="documentacao_civil">Documentação civil</Label></div>
                                        )}/>
                                        <Controller name="auxilio_vulnerabilidade.itens_uso_cotidiano" control={control} render={({ field }) => (
                                            <div className="flex items-center space-x-2"><input type="checkbox" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} id="itens_uso_cotidiano" className="h-4 w-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500" /><Label htmlFor="itens_uso_cotidiano">Itens de uso cotidiano</Label></div>
                                        )}/>
                                    </div>
                                </div>
                                
                                {/* III – Auxílio para Calamidade Pública */}
                                <div className="border p-3 rounded space-y-2 bg-gray-50">
                                    <h4 className="font-semibold text-sm">III – Auxílio para situação de Calamidade Pública</h4>
                                    <Controller name="auxilio_calamidade.beneficios_materiais" control={control} render={({ field }) => (
                                        <div className="flex items-center space-x-2"><input type="checkbox" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} id="beneficios_materiais" className="h-4 w-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500" /><Label htmlFor="beneficios_materiais">Benefícios Materiais e/ou de consumo</Label></div>
                                    )}/>
                                </div>
                            </div>
                            
                            {/* BLOCO: ANEXOS ORGANIZADOS (Consome a callback do hook) */}
                            <div className="space-y-4 border-b pb-4 pt-4">
                                <h3 className="text-lg font-semibold flex items-center gap-2 text-purple-700">
                                    <Paperclip className="h-5 w-5"/> Anexos Comprobatórios
                                </h3>
                                {!casoId && (
                                    <div className="p-3 bg-red-100 border border-red-300 text-sm text-red-800 rounded">
                                        ⚠️ **ATENÇÃO:** Não é possível anexar documentos sem vincular o **Prontuário/Caso** na busca rápida.
                                    </div>
                                )}
                                <UploadAnexosBE onFilesChange={handleFilesChange} />
                            </div>

                            {/* 3. RELATO, PARECER E OBSERVAÇÃO */}
                            <div className="space-y-4 border-b pb-4">
                                <h3 className="text-lg font-semibold flex items-center gap-2 text-green-700">
                                    <FileText className="h-5 w-5"/> Análise Técnica e Conclusão
                                </h3>
                                <div className="space-y-2">
                                    <Label htmlFor="observacao_requerente">OBSERVAÇÃO (Do Requerimento)</Label>
                                    <Textarea id="observacao_requerente" rows={4} {...register('observacao_requerente')} value={watch('observacao_requerente') || ''} />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="relato_caso_conteudo">BREVE RELATO DO CASO (Análise e Histórico)</Label>
                                    <Textarea id="relato_caso_conteudo" rows={8} {...register('relato_caso_conteudo')} value={watch('relato_caso_conteudo') || ''} />
                                    {errors.relato_caso_conteudo && <p className="text-sm text-red-500">{errors.relato_caso_conteudo.message}</p>}
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="parecer_social_conteudo">PARECER SOCIAL (Conclusão e Justificativa - Mínimo 50 caracteres)</Label>
                                    <Textarea id="parecer_social_conteudo" rows={8} {...register('parecer_social_conteudo')} value={watch('parecer_social_conteudo') || ''} />
                                    {errors.parecer_social_conteudo && <p className="text-sm text-red-500">{errors.parecer_social_conteudo.message}</p>}
                                </div>
                            </div>

                            {/* 4. DECISÃO FINAL E CONCESSÃO FINANCEIRA (Consolidado) */}
                            <div className="space-y-4">
                                <h3 className="text-lg font-semibold flex items-center gap-2 text-red-700">
                                    <DollarSign className="h-5 w-5"/> Decisão e Concessão
                                </h3>
                                <div className="grid md:grid-cols-4 gap-4">
                                    <div className="space-y-2">
                                        <Label>Parecer: Deferido / Indeferido</Label>
                                        <Controller
                                            name="parecer_status"
                                            control={control}
                                            render={({ field }) => (
                                                <Select onValueChange={field.onChange} value={field.value ?? ''}>
                                                    <SelectTrigger><SelectValue placeholder="Selecione a decisão..." /></SelectTrigger>
                                                    <SelectContent>
                                                        {STATUS_PARECER.map(status => (<SelectItem key={status} value={status}>{status}</SelectItem>))}
                                                    </SelectContent>
                                                </Select>
                                            )}
                                        />
                                        {errors.parecer_status && <p className="text-sm text-red-500">{errors.parecer_status.message}</p>}
                                    </div>
                                    
                                    {/* CAMPO PRINCIPAL DE INPUT VALOR CONCEDIDO (R$) COM COERÇÃO */}
                                    <div className="space-y-2">
                                        <Label htmlFor="valor_concessao">Valor Concedido (R$)</Label>
                                        <Controller
                                            name="valor_concessao"
                                            control={control}
                                            render={({ field }) => (
                                                <Input id="valor_concessao" type="number" step="0.01" 
                                                    value={field.value === 0 ? '' : field.value}
                                                    onChange={e => { const value = parseFloat(e.target.value); field.onChange(isNaN(value) ? 0 : value); }} />
                                            )}
                                        />
                                        {errors.valor_concessao && <p className="text-sm text-red-500">{errors.valor_concessao.message}</p>}
                                    </div>

                                    {/* Campos Bancários Condicionais */}
                                    {parecerStatus === 'DEFERIDO' && (
                                        <>
                                            <div className="space-y-2">
                                                <Label htmlFor="agencia_bancaria">Agência p/ Depósito</Label>
                                                <Input id="agencia_bancaria" {...register('agencia_bancaria')} value={watch('agencia_bancaria') || ''} />
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="conta_bancaria">Conta/PIX p/ Depósito</Label>
                                                <Input id="conta_bancaria" {...register('conta_bancaria')} value={watch('conta_bancaria') || ''} />
                                            </div>
                                        </>
                                    )}
                                </div>
                            </div>
                        </CardContent>
                        <CardFooter className="justify-end pt-4">
                            <Button type="button" variant="outline" onClick={handleClearForm} disabled={isSubmitting} className="mr-2">
                                <Eraser className="mr-2 h-4 w-4" /> Limpar
                            </Button>
                            <Button type="submit" disabled={isSubmitting || isAnaliseLoading}>
                                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                                {isEditMode ? 'Salvar Alterações (PATCH)' : 'Salvar e Finalizar Requerimento'}
                            </Button>
                        </CardFooter>
                    </Card>
                </form>
            </FormProvider>
        </div>
    );
}


