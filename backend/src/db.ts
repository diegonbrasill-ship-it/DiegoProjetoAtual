// backend/src/db.ts (CORRIGIDO PARA USO EXCLUSIVO DO POOL E SOBRESCRITA DE TIPOS)

import pg, { Pool } from "pg"; // 🛑 CORREÇÃO V.22: Importa pg para configurar tipos
import dotenv from "dotenv";

dotenv.config();

// =======================================================================
// 🚨 CORREÇÃO V.22 & V.67: SOBRESCRITA DA INFERÊNCIA DE TIPOS NUMÉRICOS
// =======================================================================
// OID 1700: NUMERIC (Dinheiro/Valores Decimais)
// Força a conversão para Float (Number) para evitar que o pg retorne como string,
// resolvendo o bug de visualização de valores para o Servidor CRAS.
pg.types.setTypeParser(1700, (val) => parseFloat(val)); 

// ID 20: INT8 (bigint) - Mantido como string (val => val) para ENUMS/IDs longos
pg.types.setTypeParser(pg.types.builtins.INT8, val => val);
// ID 23: INT4 (integer) - Mantido como string
pg.types.setTypeParser(pg.types.builtins.INT4, val => val);
// ID 21: INT2 (smallint) - Mantido como string
pg.types.setTypeParser(pg.types.builtins.INT2, val => val);


// Configuração de conexão com PostgreSQL usando variáveis de ambiente
// O Pool será a única exportação, garantindo estabilidade e reutilização de conexões.
const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_DATABASE,
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT),
});

/**
 * Função de inicialização simplificada que apenas testa a conexão.
 * A lógica DDL foi removida e movida para um sistema de migração de emergência.
 */
export async function initDb() {
    try {
        // Testa a conexão ao obter um cliente e liberá-lo
        const client = await pool.connect();
        client.release();
        console.log("🐘 Conectado ao PostgreSQL com sucesso!");
        
        // 🚨 Aviso: A inicialização do esquema (DDL) foi removida deste arquivo
        // para garantir a estabilidade. Execute o script de migração DDL de emergência.

    } catch (err) {
        console.error("❌ ERRO FATAL: Falha ao conectar ou inicializar o banco de dados.", err);
        throw err;
    }
    return pool;
}

export default pool;






