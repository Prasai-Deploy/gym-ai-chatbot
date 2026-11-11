import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Dumbbell,
  Utensils,
  Bot,
  TrendingUp,
  Award,
  Crown,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';

export function MembershipRequired() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const features = [
    {
      title: 'TRINETRA AI Coach',
      description: '24/7 intelligent copilot remembering your training history to provide adaptive coaching.',
      icon: Bot,
      color: 'from-orange-500/20 to-lime-500/20',
      iconColor: 'text-orange-400',
    },
    {
      title: 'AI Workout Progression',
      description: 'Volume-calibrated routines with active set logging and live rest timers.',
      icon: Dumbbell,
      color: 'from-lime-500/20 to-emerald-500/20',
      iconColor: 'text-lime-400',
    },
    {
      title: 'Nutrition & Hydration',
      description: 'Granular calorie, macronutrient, and water tracking customized to your performance goals.',
      icon: Utensils,
      color: 'from-blue-500/20 to-indigo-500/20',
      iconColor: 'text-blue-400',
    },
    {
      title: 'Longitudinal Analytics',
      description: 'Rich charts tracking volume progression, personal records, and body composition.',
      icon: TrendingUp,
      color: 'from-purple-500/20 to-indigo-500/20',
      iconColor: 'text-purple-400',
    },
  ];

  return (
    <div className="min-h-screen bg-[#050608] text-white flex items-center justify-center p-4 sm:p-6 md:p-8 relative overflow-hidden font-sans select-none">
      {/* Background Ambience */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-orange-600/10 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-lime-600/10 blur-[120px] pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-4xl bg-[#0C0E14] border border-white/[0.08] rounded-3xl overflow-hidden shadow-2xl backdrop-blur-xl flex flex-col z-10"
      >
        <div className="p-6 sm:p-10 flex flex-col justify-between space-y-8">
          <div>
            {/* Badge */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-500/10 border border-orange-500/20 mb-6">
              <Sparkles size={12} className="text-orange-400" />
              <span className="text-[10px] tracking-widest font-black uppercase text-orange-300">
                14-Day Free Trial Available
              </span>
            </div>

            {/* Heading */}
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.15] text-left mb-3 font-display">
              Elevate Your Training with <br />
              <span className="bg-gradient-to-r from-orange-400 via-lime-400 to-emerald-400 bg-clip-text text-transparent">
                STRIVA Membership
              </span>
            </h1>

            {/* Description */}
            <p className="text-slate-400 text-sm sm:text-base leading-relaxed max-w-2xl font-sans">
              Access to TRINETRA AI Coach, workout logging, and performance analytics requires an active membership or 14-day free trial. Start your trial today or select an annual or monthly plan.
            </p>

            {/* 4 Feature Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-8">
              {features.map((feature, idx) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl bg-[#11141D] border border-white/[0.06] flex gap-3.5 items-start"
                  >
                    <div className={`p-2.5 rounded-xl bg-gradient-to-br ${feature.color} flex items-center justify-center shrink-0 h-10 w-10`}>
                      <Icon size={18} className={feature.iconColor} />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-white">{feature.title}</h4>
                      <p className="text-slate-400 text-xs leading-relaxed mt-1">{feature.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pricing Summary Strip */}
          <div className="p-4 rounded-2xl bg-[#11141D]/60 border border-white/[0.06] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-300">
            <div>
              <span className="font-bold text-white">Transparent Plans:</span> ₹799/month or ₹6,999/year (~₹583/mo). Cancel anytime with zero fees.
            </div>
            <div className="text-[11px] text-lime-400 font-semibold shrink-0">
              ✓ 14 days free on first signup
            </div>
          </div>

          {/* Actions Section */}
          <div className="border-t border-white/[0.08] pt-6 flex flex-col sm:flex-row gap-4 items-center justify-between">
            <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => navigate('/pricing')}
                className="w-full sm:w-auto px-6 py-3.5 bg-lime-500 hover:bg-lime-400 text-black font-extrabold text-xs sm:text-sm rounded-xl shadow-lg shadow-lime-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>View Membership Plans</span>
                <ArrowRight size={16} />
              </button>

              <button
                type="button"
                onClick={() => navigate(user ? '/v3/dashboard' : '/login')}
                className="w-full sm:w-auto px-5 py-3.5 bg-[#1F2433] hover:bg-[#2A3146] text-slate-200 font-semibold text-xs sm:text-sm rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span>{user ? 'Go to Dashboard' : 'Sign In with Google'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-xs text-slate-400 hover:text-white transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <ArrowLeft size={14} />
              <span>Back to Home</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
