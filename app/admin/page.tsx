'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
// 👇 Switched to React Icons
import { FiTrash2, FiRefreshCw, FiAlertTriangle, FiHome, FiLoader, FiClock } from 'react-icons/fi';

export default function AdminDashboard() {
  const [apiKey, setApiKey] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [processingEmail, setProcessingEmail] = useState<string | null>(null);

  useEffect(() => {
    const savedKey = localStorage.getItem('admin_key');
    if (savedKey) { setApiKey(savedKey); fetchAccounts(savedKey); }
  }, []);

  async function fetchAccounts(key: string) {
    try {
      const res = await fetch('/api/accounts', { headers: { 'x-api-key': key } });
      
      // 👇 NEW: Check for Server Errors (500)
      if (res.status === 500) {
        const text = await res.text();
        alert("Server Error (500): Check Vercel Logs. \n" + text.substring(0, 100));
        return;
      }

      if (res.status === 401) { 
        setAuthorized(false); 
        alert("Invalid Key: The key you entered does not match COOKIE_API_KEY in Vercel."); 
      } 
      else {
        const data = await res.json();
        setAccounts(Array.isArray(data) ? data : []);
        setAuthorized(true);
        localStorage.setItem('admin_key', key);
      }
    } catch (e: any) { 
      // 👇 NEW: Show Network Errors
      alert("Network Connection Error: " + e.message);
    }
  }


  async function deleteAccount(email: string) {
    if(!confirm(`Delete ${email}?`)) return;
    await fetch(`/api/accounts?email=${email}`, { 
        method: 'DELETE', 
        headers: { 'x-api-key': apiKey } 
    });
    fetchAccounts(apiKey);
  }

  async function refreshAccount(email: string) {
    setProcessingEmail(email);
    await fetch('/api/accounts', { 
        method: 'POST', 
        headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json' }, 
        body: JSON.stringify({ email }) 
    });
    await fetchAccounts(apiKey);
    setProcessingEmail(null);
  }

  if (!authorized) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#0a0a0a] text-white">
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 p-8 rounded-xl w-full max-w-sm text-center">
            <FiAlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-4"/>
            <h1 className="text-xl font-bold mb-4">Admin Access</h1>
            <input type="password" placeholder="Enter Security Key" className="w-full bg-black/40 border border-white/10 rounded p-3 mb-4 outline-none focus:border-red-500" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
            <button onClick={() => fetchAccounts(apiKey)} className="w-full bg-red-600 hover:bg-red-500 text-white font-bold py-3 rounded transition">Enter</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-8 border-b border-white/5 pb-6">
          <div className="flex items-center gap-4">
             <Link href="/" className="p-2 rounded-lg bg-white/5 hover:bg-white/10 transition"><FiHome className="w-5 h-5 text-neutral-400" /></Link>
             <h1 className="text-3xl font-bold">Admin Panel</h1>
          </div>
          <button onClick={() => fetchAccounts(apiKey)} className="bg-white/5 hover:bg-white/10 px-4 py-2 rounded text-sm transition border border-white/5">Refresh Data</button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
            <div className="bg-white/5 border border-white/10 p-4 rounded-lg border-l-4 border-neutral-500">
                <div className="text-neutral-400 text-xs font-bold uppercase">Total Accounts</div>
                <div className="text-2xl font-bold">{accounts.length}</div>
            </div>
            <div className="bg-white/5 border border-white/10 p-4 rounded-lg border-l-4 border-green-500">
                <div className="text-green-400 text-xs font-bold uppercase">Valid</div>
                <div className="text-2xl font-bold">{accounts.filter(a => a.status === 'valid').length}</div>
            </div>
            <div className="bg-white/5 border border-white/10 p-4 rounded-lg border-l-4 border-red-500">
                <div className="text-red-400 text-xs font-bold uppercase">Errors</div>
                <div className="text-2xl font-bold">{accounts.filter(a => a.status === 'error').length}</div>
            </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {accounts.map(acc => {
            const isProcessing = processingEmail === acc.email;
            return (
            <div key={acc._id} className={`bg-white/5 border border-white/10 p-5 rounded-lg transition relative overflow-hidden ${isProcessing ? 'border-orange-500' : ''}`}>
              {isProcessing && (
                  <div className="absolute inset-0 bg-black/80 backdrop-blur-sm z-10 flex flex-col items-center justify-center text-orange-400">
                      <FiLoader className="w-8 h-8 animate-spin mb-2" />
                      <span className="text-xs font-bold animate-pulse">RUNNING BOT...</span>
                  </div>
              )}
              <div className="flex justify-between items-start mb-3">
                <div className="font-mono text-sm truncate w-32 font-bold text-neutral-200">{acc.email}</div>
                <div className={`text-[10px] px-2 py-0.5 rounded uppercase font-bold tracking-wider ${
                  acc.status === 'valid' ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
                }`}>
                  {acc.status}
                </div>
              </div>
              <div className="space-y-2 mb-4">
                  <div className="text-xs text-neutral-500 flex items-center gap-1">
                    <FiClock className="w-3 h-3" />
                    {acc.last_updated ? new Date(acc.last_updated).toLocaleString() : 'Never'}
                  </div>
                  {acc.error_msg ? (
                      <div className="text-xs text-red-400 bg-red-950/30 p-2 rounded border border-red-900/50">⚠️ {acc.error_msg}</div>
                  ) : (
                      <div className="text-xs text-green-400 bg-green-950/30 p-2 rounded border border-green-900/50">
                          🍪 Cookies: {acc.cookies ? Object.keys(acc.cookies).length : 0}
                      </div>
                  )}
              </div>
              <div className="flex gap-2 border-t border-white/5 pt-3 mt-auto">
                <button onClick={() => refreshAccount(acc.email)} disabled={isProcessing} className="flex-1 bg-white/5 hover:bg-white/10 text-xs py-2 rounded flex items-center justify-center gap-1 transition">
                  <FiRefreshCw className={`w-3 h-3 ${isProcessing ? 'animate-spin' : ''}`}/> Re-Login
                </button>
                <button onClick={() => deleteAccount(acc.email)} className="bg-red-500/10 hover:bg-red-500/20 text-red-400 p-2 rounded transition">
                  <FiTrash2 className="w-4 h-4"/>
                </button>
              </div>
            </div>
          )})}
        </div>
      </div>
    </div>
  );
}
