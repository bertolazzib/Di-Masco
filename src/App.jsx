import React, { useState, useEffect, createContext, useContext } from 'react';
import { db, auth } from './services/firebase';
import { 
  collection, query, onSnapshot, orderBy, addDoc, 
  updateDoc, doc, serverTimestamp, getDoc 
} from 'firebase/firestore';
import { 
  signInWithEmailAndPassword, onAuthStateChanged, signOut 
} from 'firebase/auth';
import { 
  LayoutDashboard, Package, History, LogOut, Plus, 
  Minus, Search, AlertCircle, Filter, TrendingUp, Users 
} from 'lucide-react';
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, 
  Cell, LineChart, Line, CartesianGrid, Legend 
} from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';

// --- CONTEXTO DE AUTENTICAÇÃO E PERMISSÕES ---
const AuthContext = createContext({});

export default function App() {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null); // 'admin' ou 'staff'
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      if (u) {
        // Busca a permissão do usuário no Firestore
        const userDoc = await getDoc(doc(db, 'users', u.uid));
        setRole(userDoc.exists() ? userDoc.data().role : 'staff');
        setUser(u);
      } else {
        setUser(null);
        setRole(null);
      }
      setLoading(false);
    });
  }, []);

  if (loading) return (
    <div className="h-screen bg-black flex items-center justify-center">
      <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-green-500"></div>
    </div>
  );

  return (
    <AuthContext.Provider value={{ user, role }}>
      {!user ? <LoginPage /> : <MainLayout />}
    </AuthContext.Provider>
  );
}

// --- LAYOUT PRINCIPAL COM NAVEGAÇÃO ---
function MainLayout() {
  const { role } = useContext(AuthContext);
  const [activeTab, setActiveTab] = useState(role === 'admin' ? 'dashboard' : 'inventory');
  const [products, setProducts] = useState([]);
  const [history, setHistory] = useState([]);

  // Listeners em tempo real
  useEffect(() => {
    const qProd = query(collection(db, 'products'), orderBy('name', 'asc'));
    const qHist = query(collection(db, 'history'), orderBy('time', 'desc'));

    const unsubP = onSnapshot(qProd, (s) => setProducts(s.docs.map(d => ({id: d.id, ...d.data()}))));
    const unsubH = onSnapshot(qHist, (s) => setHistory(s.docs.map(d => ({id: d.id, ...d.data()}))));

    return () => { unsubP(); unsubH(); };
  }, []);

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col md:flex-row">
      {/* Sidebar Lateral */}
      <aside className="w-full md:w-72 bg-black border-r border-zinc-800 p-6 flex flex-col gap-8">
        <div className="flex flex-col items-center gap-2">
          <h1 className="text-3xl font-black italic tracking-tighter text-white">DI MASCO</h1>
          <div className="flex h-1 w-24 rounded-full overflow-hidden">
            <div className="flex-1 bg-[#008C45]"></div>
            <div className="flex-1 bg-white"></div>
            <div className="flex-1 bg-[#CD212A]"></div>
          </div>
        </div>

        <nav className="flex-1 space-y-2">
          {role === 'admin' && (
            <MenuButton active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} icon={<LayoutDashboard/>} label="Dashboard" />
          )}
          <MenuButton active={activeTab === 'inventory'} onClick={() => setActiveTab('inventory')} icon={<Package/>} label="Estoque" />
          <MenuButton active={activeTab === 'history'} onClick={() => setActiveTab('history')} icon={<History/>} label="Movimentações" />
          {role === 'admin' && (
            <MenuButton active={activeTab === 'users'} onClick={() => setActiveTab('users')} icon={<Users/>} label="Equipe" />
          )}
        </nav>

        <button onClick={() => signOut(auth)} className="flex items-center gap-3 p-4 text-zinc-500 hover:text-red-500 transition-all rounded-xl hover:bg-red-500/10 font-bold">
          <LogOut size={20}/> Sair do Sistema
        </button>
      </aside>

      {/* Área de Conteúdo */}
      <main className="flex-1 p-4 md:p-10 overflow-y-auto">
        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && <AdminDashboard products={products} history={history} />}
          {activeTab === 'inventory' && <InventoryPanel products={products} role={role} />}
          {activeTab === 'history' && <HistoryTable history={history} />}
        </AnimatePresence>
      </main>
    </div>
  );
}

// --- COMPONENTES DE PÁGINA ---

function AdminDashboard({ products, history }) {
  const lowStock = products.filter(p => p.currentStock <= p.minStock);
  
  return (
    <motion.div initial={{opacity:0, y:20}} animate={{opacity:1, y:0}} className="space-y-8">
      <header>
        <h2 className="text-4xl font-black uppercase italic tracking-tight">Painel de Gestão</h2>
        <p className="text-zinc-500">Acompanhamento em tempo real da Di Masco</p>
      </header>

      {/* Alertas Críticos */}
      {lowStock.length > 0 && (
        <div className="bg-red-500/10 border border-red-500/50 p-4 rounded-2xl flex items-center gap-4 text-red-500">
          <AlertCircle className="animate-pulse" />
          <span className="font-bold">Atenção: {lowStock.length} itens abaixo do estoque mínimo!</span>
        </div>
      )}

      {/* Cards de Resumo */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <StatCard title="Total de Insumos" value={products.length} icon={<Package className="text-blue-500"/>} />
        <StatCard title="Saídas (Hoje)" value={history.filter(h => h.type === 'saida').length} icon={<TrendingUp className="text-red-500"/>} />
        <StatCard title="Status do Giro" value="85%" icon={<TrendingUp className="text-green-500"/>} />
      </div>

      {/* Gráficos Profissionais */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-zinc-900/50 border border-zinc-800 p-6 rounded-3xl">
          <h3 className="text-xl font-bold mb-6">Níveis de Estoque por Insumo</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={products}>
                <XAxis dataKey="name" stroke="#52525b" fontSize={12} />
                <YAxis stroke="#52525b" />
                <Tooltip cursor={{fill: '#27272a'}} contentStyle={{backgroundColor: '#09090b', border: 'none', borderRadius: '12px'}} />
                <Bar dataKey="currentStock" radius={[4, 4, 0, 0]}>
                  {products.map((p, i) => (
                    <Cell key={i} fill={p.currentStock <= p.minStock ? '#CD212A' : '#008C45'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-zinc-900/50 border border-zinc-800 p-6 rounded-3xl">
          <h3 className="text-xl font-bold mb-6">Ranking de Consumo</h3>
          <div className="space-y-4">
            {products.slice(0, 4).map(p => (
              <div key={p.id} className="flex items-center justify-between">
                <span className="text-zinc-400 font-medium">{p.name}</span>
                <div className="flex-1 mx-4 h-2 bg-zinc-800 rounded-full overflow-hidden">
                  <div className="h-full bg-white" style={{width: `${(p.currentStock / p.maxStock) * 100}%`}}></div>
                </div>
                <span className="font-mono">{p.currentStock}{p.unit}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function InventoryPanel({ products, role }) {
  const [searchTerm, setSearchTerm] = useState('');
  
  const filtered = products.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    p.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleUpdate = async (product, type, amount = 1) => {
    const change = type === 'entrada' ? amount : -amount;
    const newQty = product.currentStock + change;

    if (newQty < 0) return alert("Erro: Estoque não pode ser negativo!");

    await updateDoc(doc(db, 'products', product.id), { currentStock: newQty });
    await addDoc(collection(db, 'history'), {
      productId: product.id,
      productName: product.name,
      type,
      qty: amount,
      user: auth.currentUser.email,
      time: serverTimestamp()
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <h1 className="text-3xl font-black uppercase italic">Gerenciamento</h1>
        <div className="relative w-full md:w-96">
          <Search className="absolute left-4 top-3 text-zinc-500" size={20} />
          <input 
            type="text" 
            placeholder="Buscar insumo (ex: Farinha, Coca...)" 
            className="w-full bg-zinc-900 border border-zinc-800 p-3 pl-12 rounded-2xl focus:ring-2 ring-green-500 outline-none transition-all"
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map(p => (
          <motion.div layout key={p.id} className="bg-zinc-900 border border-zinc-800 p-6 rounded-[2rem] hover:border-zinc-700 transition-all group">
            <div className="flex justify-between items-start mb-6">
              <div>
                <span className="text-[10px] uppercase tracking-widest text-zinc-500 font-bold">{p.category}</span>
                <h3 className="text-xl font-bold text-white group-hover:text-green-500 transition-colors">{p.name}</h3>
              </div>
              <div className="text-right">
                <p className={`text-2xl font-black font-mono ${p.currentStock <= p.minStock ? 'text-red-500' : 'text-white'}`}>
                  {p.currentStock}
                </p>
                <p className="text-[10px] text-zinc-500 uppercase">{p.unit}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button 
                onClick={() => handleUpdate(p, 'saida')}
                className="flex items-center justify-center gap-2 bg-zinc-800 hover:bg-red-600/20 hover:text-red-500 py-4 rounded-2xl transition-all font-bold"
              >
                <Minus size={18}/> SAÍDA
              </button>
              <button 
                onClick={() => handleUpdate(p, 'entrada')}
                className="flex items-center justify-center gap-2 bg-zinc-800 hover:bg-green-600/20 hover:text-green-500 py-4 rounded-2xl transition-all font-bold"
              >
                <Plus size={18}/> ENTRADA
              </button>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// --- COMPONENTES ATÔMICOS (UI) ---

function MenuButton({ active, icon, label, onClick }) {
  return (
    <button 
      onClick={onClick}
      className={`w-full flex items-center gap-4 p-4 rounded-2xl font-bold transition-all ${
        active 
          ? 'bg-gradient-to-r from-[#008C45] to-[#006b35] text-white shadow-lg shadow-green-900/20' 
          : 'text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200'
      }`}
    >
      {React.cloneElement(icon, { size: 22 })}
      {label}
    </button>
  );
}

function StatCard({ title, value, icon }) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-3xl">
      <div className="flex justify-between items-center mb-4">
        <span className="text-zinc-500 text-sm font-medium uppercase tracking-wider">{title}</span>
        {icon}
      </div>
      <span className="text-4xl font-black">{value}</span>
    </div>
  );
}

function LoginPage() {
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');

  const login = () => signInWithEmailAndPassword(auth, email, pass).catch(e => alert(e.message));

  return (
    <div className="h-screen bg-black flex items-center justify-center p-6 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')]">
      <div className="max-w-md w-full bg-zinc-950 p-10 rounded-[3rem] border border-zinc-800 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 flex">
          <div className="flex-1 bg-[#008C45]"></div>
          <div className="flex-1 bg-white"></div>
          <div className="flex-1 bg-[#CD212A]"></div>
        </div>
        
        <div className="text-center mb-10 mt-4">
          <h1 className="text-5xl font-black italic tracking-tighter text-white">DI MASCO</h1>
          <p className="text-zinc-500 uppercase text-[10px] tracking-[0.3em] mt-2">Inventory System Professional</p>
        </div>

        <div className="space-y-4">
          <input 
            type="email" 
            placeholder="E-mail profissional" 
            className="w-full p-5 bg-black border border-zinc-800 rounded-2xl text-white focus:border-green-500 outline-none transition-all shadow-inner"
            onChange={e => setEmail(e.target.value)}
          />
          <input 
            type="password" 
            placeholder="Senha secreta" 
            className="w-full p-5 bg-black border border-zinc-800 rounded-2xl text-white focus:border-green-500 outline-none transition-all shadow-inner"
            onChange={e => setPass(e.target.value)}
          />
          <button 
            onClick={login}
            className="w-full py-5 bg-white text-black font-black rounded-2xl hover:bg-green-500 hover:text-white transition-all transform active:scale-95 shadow-xl uppercase tracking-widest mt-4"
          >
            Acessar Painel
          </button>
        </div>
      </div>
    </div>
  );
}

function HistoryTable({ history }) {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-black uppercase italic">Histórico de Fluxo</h1>
      <div className="bg-zinc-900 border border-zinc-800 rounded-[2rem] overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-black/50 text-zinc-500 text-xs uppercase tracking-widest">
            <tr>
              <th className="p-6">Insumo</th>
              <th className="p-6">Operação</th>
              <th className="p-6">Qtd</th>
              <th className="p-6">Responsável</th>
              <th className="p-6">Horário</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {history.map(h => (
              <tr key={h.id} className="hover:bg-white/[0.02] transition-all">
                <td className="p-6 font-bold">{h.productName}</td>
                <td className="p-6">
                  <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${
                    h.type === 'entrada' ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'
                  }`}>
                    {h.type}
                  </span>
                </td>
                <td className="p-6 font-mono font-bold text-lg">{h.qty}</td>
                <td className="p-6 text-zinc-400 text-sm">{h.user}</td>
                <td className="p-6 text-zinc-500 text-xs">
                   {h.time?.toDate().toLocaleString('pt-BR')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}