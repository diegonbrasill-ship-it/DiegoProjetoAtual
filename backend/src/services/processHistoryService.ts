// backend/src/services/processHistoryService.ts

import pool from '../db';

/**
 * Tipos de ações definidas para o histórico de processos.
 * Garante consistência na base de dados.
 */
type ProcessActionType = 
    'REQUERIMENTO_REGISTRADO' | 
    'STATUS_ALTERADO' | 
    'INCLUSAO_EM_LOTE' | 
    'ATUALIZACAO_CONTEUDO' | 
    'ARQUIVAMENTO';

interface ProcessHistoryOptions {
    instrumentalId: number;
    userId: number;
    // 🛑 MELHORIA: Restringindo 'action' a um tipo literal conhecido.
    action: ProcessActionType; 
    details?: object; 
}

/**
 * Registra uma ação na tabela processo_historico para rastreamento da Timeline.
 */
export async function logProcessHistory({ instrumentalId, userId, action, details }: ProcessHistoryOptions): Promise<void> {
    try {
        await pool.query(
            // A ordem dos parâmetros no SQL está correta: $1: instrumental_id, $2: servidor_id, $3: acao, $4: detalhes
            `INSERT INTO processo_historico (instrumental_id, servidor_id, acao, detalhes, data_acao) 
             VALUES ($1, $2, $3, $4, NOW())`,
            [instrumentalId, userId, action, details ? JSON.stringify(details) : null]
        );
    } catch (error) {
        // 🛑 MELHORIA: Logar a ação que falhou para facilitar o rastreio da causa.
        console.error(`❌ FALHA CRÍTICA: Não foi possível registrar histórico do processo (Ação: ${action}). Verificar tabela 'processo_historico'.`, error);
        // Não lançamos o erro para não quebrar a operação principal (POST/PUT)
    }
}