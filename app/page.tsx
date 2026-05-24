'use client';
import { useState } from 'react';
import Link from 'next/link';
import { FiLoader, FiCheckCircle, FiXCircle, FiShield, FiLock } from 'react-icons/fi';

export default function Home() {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{type: 'success' | 'error', msg: string} | null>(null);

  async function handleSubmit(e: any) {
    e.preventDefault();
    console.log("Submit clicked..."); // Debug Log
    
    setLoading(true);
    setStatus({ type: 'success', msg: 'Connecting to Bot...' }); // Show immediate feedback

    const email = e.target.email.value;
    const password = e.target.password.value;
    const apiKey = process.env.NEXT_PUBLIC_API_KEY || '';

    console.log("Using Public Key:", apiKey ? "Yes (Hidden)" : "MISSING!"); // Debug Log

    try {
      const res = await fetch('/api/accounts', {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json', 
            'x-api-key': apiKey 
        },
        body: JSON.stringify({ email, password }),
      });
      
      console.log("Response Status:", res.status); // Debug Log
      
      const data = await res.json();
      
      if (res.ok) {
        setStatus({ type: 'success', msg: `Success! Connected.` });
        e.target.reset();
      } else {
        setStatus({ type: 'error', msg: `Error ${res.status}: ${data.error || 'Failed'}` });
      }
    } catch (err: any) {
      console.error("Fetch Error:", err);
      setStatus({ type: 'error', msg: 'Network Error: ' + err.message });
    } finally {
      setLoading(false);
    }
  }


  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 relative overflow-hidden bg-[#0a0a0a] text-white">
      
      {/* Background Blobs */}
      <div className="absolute top-0 left-0 w-96 h-96 bg-orange-600/20 rounded-full blur-[128px] -translate-x-1/2 -translate-y-1/2 pointer-events-none"></div>
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-blue-600/10 rounded-full blur-[128px] translate-x-1/2 translate-y-1/2 pointer-events-none"></div>

      {/* Admin Link Icon */}
      <Link href="/admin" className="absolute top-6 right-6 p-3 rounded-full bg-white/5 hover:bg-white/10 transition group border border-white/5">
        <FiLock className="w-5 h-5 text-neutral-400 group-hover:text-orange-500 transition-colors" />
      </Link>

      <div className="w-full max-w-md bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-8 shadow-2xl z-10">
        <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14 bg-gradient-to-br from-orange-500 to-red-600 rounded-xl shadow-lg shadow-orange-500/20 mb-4">
                <FiShield className="w-7 h-7 text-white" />
            </div>
          <h1 className="text-2xl font-bold tracking-tight">OrangeBot</h1>
          <p className="text-neutral-500 text-sm mt-1">Account Manager</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="text-xs font-bold text-neutral-400 uppercase ml-1">Email Address</label>
            <input name="email" type="email" required className="w-full mt-1 input-field rounded-lg p-3 outline-none transition" placeholder="user@example.com" />
          </div>
          <div>
            <label className="text-xs font-bold text-neutral-400 uppercase ml-1">Password</label>
            <input name="password" type="password" required className="w-full mt-1 input-field rounded-lg p-3 outline-none transition" placeholder="••••••••" />
          </div>
          <button disabled={loading} className="w-full bg-white text-black font-bold h-12 rounded-lg hover:bg-neutral-200 transition flex items-center justify-center gap-2 mt-2 shadow-lg">
            {loading ? <FiLoader className="animate-spin w-4 h-4"/> : 'Connect Account'}
          </button>
        </form>

        {status && (
          <div className={`mt-6 p-4 rounded-lg flex items-center gap-3 border ${status.type === 'success' ? 'bg-green-500/10 border-green-500/20 text-green-400' : 'bg-red-500/10 border-red-500/20 text-red-400'}`}>
            {status.type === 'success' ? <FiCheckCircle className="w-5 h-5"/> : <FiXCircle className="w-5 h-5"/>}
            <span className="text-sm font-medium">{status.msg}</span>
          </div>
        )}
      </div>
    </main>
  );
}
