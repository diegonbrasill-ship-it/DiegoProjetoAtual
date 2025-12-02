// frontend/src/App.tsx 

import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import React from 'react'; 
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Cadastro from "./pages/Cadastro";
import Consulta from "./pages/Consulta";
import CasoDetalhe from "./pages/CasoDetalhe";
import PainelVigilancia from "./pages/PainelVigilancia/PainelVigilancia";
import Relatorios from "./pages/Relatorios";
import Integracoes from "./pages/Integracoes";
import GerenciarUsuarios from "./pages/GerenciarUsuarios";
import ControleMSE from "./pages/ControleMSE";
import Demandas from "./pages/Demandas";
import DemandaDetalhe from "./pages/DemandaDetalhe";

// ⭐️ NOVOS COMPONENTES CRAS IMPORTADOS ⭐️
// Atenção: Certifique-se de que cada arquivo .tsx tem o conteúdo correto!
import CrasProntuario from "./pages/Cras/CrasProntuario"; 
import CrasConsulta from "./pages/Cras/CrasConsulta"; 
import CrasProntuarioView from "./pages/Cras/CrasProntuarioView"; 
import GerarMemorando from "./pages/Cras/GerarMemorando"; // <-- FORMULÁRIO/SUGESTÃO
import GestaoMemorandos from "./pages/Cras/GestaoMemorandos"; // <-- LISTAGEM DE LOTES
import CrasInstrumentaisConsulta from "./pages/Cras/CrasInstrumentaisConsulta"; 
import InstrumentalDetalhe from "./pages/Cras/InstrumentalDetalhe";
import PrintMemorando from "./pages/Cras/PrintMemorando"; 
import RequerimentoBE from "./pages/Cras/RequerimentoBE"; 
import PrintParecerSocial from "./pages/Cras/PrintParecerSocial"; 

import { Settings } from "lucide-react"; 
import { usePermissoesSUAS } from "./hooks/usePermissoesSUAS";
import 'leaflet/dist/leaflet.css';

// ===============================================================
// Componente EmBreve (Mantido)
// ===============================================================
function EmBreve() {
    return (
        <div className="flex flex-col items-center justify-center p-20 bg-white rounded-lg shadow-lg">
            <Settings className="h-16 w-16 text-gray-400 mb-4 animate-spin" />
            <h1 className="text-2xl font-bold text-gray-700">Módulo em Desenvolvimento</h1>
            <p className="text-gray-500">Esta funcionalidade será implementada em breve. Agradecemos a compreensão.</p>
        </div>
    );
}

// ===============================================================
// Componente de Redirecionamento Inicial (Mantido)
// ===============================================================
function RedirectHome() {
    const { isAuthenticated, isLoading } = useAuth();
    const { isGestorGeral, isVigilancia, isLotadoNoCRAS, isLotadoNoCreas, userCrasUnit } = usePermissoesSUAS();
    const location = useLocation();

    if (isLoading) return <div>Carregando sistema...</div>;
    if (!isAuthenticated) return <Navigate to="/login" replace />;

    if (location.pathname === '/') {
        if (isGestorGeral) {
            return <Navigate to="/dashboard" replace />;
        }
        if (isVigilancia) {
            return <Navigate to="/painel-vigilancia" replace />;
        }
        if (isLotadoNoCRAS && userCrasUnit) {
            return <Navigate to={`/cras/${userCrasUnit.urlName}/cadastro`} replace />;
        }
        if (isLotadoNoCreas) {
            return <Navigate to="/cadastro" replace />;
        }
    }
    
    return <Navigate to="/dashboard" replace />;
}
// ===============================================================

// ===============================================================
// PROTEÇÃO DE ROTAS DINÂMICA (Mantido)
// ===============================================================
function RouteProtegida({ element, requiredAccess, fallbackPath = "/dashboard" }: 
    { element: JSX.Element, requiredAccess: 'ANALISE' | 'CREAS_OP' | 'CRAS' | 'ADMIN' | 'VIGILANCIA', fallbackPath?: string }) {
    
    const { isAuthenticated, isLoading } = useAuth();
    const { 
        canAccessAnaliseGroup, canViewCreasOperacional, isLotadoNoCRAS, 
        canManageUsers, isVigilancia, canViewCRAS 
    } = usePermissoesSUAS();
    
    const canViewAnyCrasModule = isLotadoNoCRAS || canViewCRAS; 
    
    if (isLoading || !isAuthenticated) {
        if (!isAuthenticated && !isLoading) return <Navigate to="/login" replace />;
        return <div>Carregando sistema...</div>;
    }

    let hasPermission = false;

    switch (requiredAccess) {
        case 'ADMIN': hasPermission = canManageUsers; break;
        case 'ANALISE': hasPermission = canAccessAnaliseGroup; break;
        case 'CREAS_OP': hasPermission = canViewCreasOperacional; break;
        case 'CRAS': hasPermission = canViewAnyCrasModule; break;
        case 'VIGILANCIA': hasPermission = isVigilancia; break;
        default: hasPermission = false;
    }

    return hasPermission ? element : <Navigate to={fallbackPath} replace />;
}
// ===============================================================

function PrivateRoute({ children }: { children: JSX.Element }) {
    const { isAuthenticated, isLoading } = useAuth();

    if (isLoading) {
        return <div>Carregando sistema...</div>;
    }

    return isAuthenticated ? children : <Navigate to="/login" />;
}

export default function App() {
    return (
        <AuthProvider>
            <BrowserRouter>
                <Routes>
                    <Route path="/login" element={<Login />} />

                    {/* 🟢 ROTAS EXCLUSIVAS DE IMPRESSÃO (FORA DO LAYOUT) 🟢 */}
                    <Route 
                        path="cras/:unitName/beneficios/memorandos/:id/imprimir" 
                        element={<RouteProtegida element={<PrintMemorando />} requiredAccess="CRAS" fallbackPath="/dashboard" />} 
                    />

                    {/* ROTA DE IMPRESSÃO DO PARECER SOCIAL */}
                    <Route 
                        path="cras/:unitName/instrumentais/:id/imprimir" 
                        element={<RouteProtegida element={<PrintParecerSocial />} requiredAccess="CRAS" fallbackPath="/dashboard" />} 
                    />

                    <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
                        <Route index element={<RedirectHome />} /> 
                        
                        {/* ROTAS DE ANÁLISE E GESTÃO */}
                        <Route path="dashboard" element={<RouteProtegida element={<Dashboard />} requiredAccess="ANALISE" />} />
                        <Route path="painel-vigilancia" element={<RouteProtegida element={<PainelVigilancia />} requiredAccess="ANALISE" />} />
                        <Route path="relatorios" element={<RouteProtegida element={<Relatorios />} requiredAccess="ANALISE" />} />
                        <Route path="integracoes" element={<RouteProtegida element={<Integracoes />} requiredAccess="ANALISE" />} />
                        
                        {/* ROTAS CREAS */}
                        <Route path="cadastro" element={<RouteProtegida element={<Cadastro />} requiredAccess="ANALISE" />} /> 
                        <Route path="cadastro/:id" element={<RouteProtegida element={<Cadastro />} requiredAccess="ANALISE" />} />
                        <Route path="consulta" element={<RouteProtegida element={<Consulta />} requiredAccess="ANALISE" />} /> 
                        <Route path="caso/:id" element={<RouteProtegida element={<CasoDetalhe />} requiredAccess="ANALISE" />} />
                        <Route path="demandas" element={<RouteProtegida element={<Demandas />} requiredAccess="ANALISE" />} />
                        <Route path="demandas/:id" element={<RouteProtegida element={<DemandaDetalhe />} requiredAccess="ANALISE" />} />
                        <Route path="controle-mse" element={<RouteProtegida element={<ControleMSE />} requiredAccess="CREAS_OP" />} />

                        {/* ROTAS DO NOVO MÓDULO CRAS */}
                        <Route path="cras/:unitName/cadastro" element={<RouteProtegida element={<CrasProntuario />} requiredAccess="CRAS" fallbackPath="/dashboard" />} />
                        <Route path="cras/:unitName/cadastro/:id" element={<RouteProtegida element={<CrasProntuario />} requiredAccess="CRAS" fallbackPath="/dashboard" />} />
                        <Route path="cras/:unitName/consulta" element={<RouteProtegida element={<CrasConsulta />} requiredAccess="CRAS" fallbackPath="/dashboard" />} />
                        <Route path="cras/:unitName/prontuario/:id" element={<RouteProtegida element={<CrasProntuarioView />} requiredAccess="CRAS" fallbackPath="/dashboard" />} />
                        <Route path="cras/:unitName/gestantes" element={<RouteProtegida element={<EmBreve />} requiredAccess="CRAS" fallbackPath="/dashboard" />} />
                        
                        {/* ROTA INSTRUMENTAIS (Consulta/Listagem) */}
                        <Route 
                            path="cras/:unitName/instrumentais" 
                            element={<RouteProtegida element={<CrasInstrumentaisConsulta />} requiredAccess="CRAS" fallbackPath="/dashboard" />} 
                        />

                        {/* ROTA INSTRUMENTAIS (Visualização Detalhada) */}
                        <Route 
                            path="cras/:unitName/instrumentais/:id/detalhe" 
                            element={<RouteProtegida element={<InstrumentalDetalhe />} requiredAccess="CRAS" fallbackPath="/dashboard" />} 
                        />
                        
                        {/* ROTA DE CRIAÇÃO: NOVO REQUERIMENTO/PARECER (Formulário de Criação) */}
                        <Route 
                            path="cras/:unitName/beneficios/novo-requerimento" 
                            element={<RouteProtegida element={<RequerimentoBE />} requiredAccess="CRAS" fallbackPath="/dashboard" />} 
                        />
                        
                        {/* ROTAS PARA GERAR E ACOMPANHAR LOTES */}
                        <Route 
                            path="cras/:unitName/beneficios/gerar-memorando" 
                            element={<RouteProtegida element={<GerarMemorando />} requiredAccess="CRAS" fallbackPath="/dashboard" />} 
                        />
                        <Route 
                            path="cras/:unitName/beneficios/gestao-lotes" 
                            element={<RouteProtegida element={<GestaoMemorandos />} requiredAccess="CRAS" fallbackPath="/dashboard" />} 
                        />
                        
                        {/* ROTAS DE ADMINISTRAÇÃO */}
                        <Route path="gerenciar-usuarios" element={<RouteProtegida element={<GerenciarUsuarios />} requiredAccess="ADMIN" />} />
                    </Route>

                    <Route path="*" element={<Navigate to="/login" />} />
                </Routes>
            </BrowserRouter>
        </AuthProvider>
    );
}
