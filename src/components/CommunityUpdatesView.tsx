import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MessageSquare, Send, Radio, Sparkles, User as LucideUser, Bell, ShieldCheck, Share2 } from 'lucide-react';
import { db, auth, collection, onSnapshot, query, orderBy, limit, setDoc, doc, handleFirestoreError, OperationType } from '../firebase';
import { useToast } from '../context/ToastContext';

interface FeedMessage {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  text: string;
  matchTitle?: string;
  predictionTip?: string;
  timestamp: number;
}

interface AppAnnouncement {
  id: string;
  title: string;
  content: string;
  version: string;
  timestamp: number;
}

export const CommunityUpdatesView: React.FC = () => {
  const [messages, setMessages] = useState<FeedMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [matchTipInput, setMatchTipInput] = useState('');
  const [announcements, setAnnouncements] = useState<AppAnnouncement[]>([]);
  const [activeSubTab, setActiveSubTab] = useState<'chat' | 'announcements'>('chat');
  const [isPosting, setIsPosting] = useState(false);

  const toasts = useToast();
  const currentUser = auth.currentUser;

  // Real-time listener for community feed messages
  useEffect(() => {
    try {
      const feedRef = collection(db, 'community_feed');
      const q = query(feedRef, orderBy('timestamp', 'desc'), limit(30));

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const loaded: FeedMessage[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          loaded.push({
            id: docSnap.id,
            userId: data.userId || 'anon',
            userName: data.userName || 'Parieur Anonyme',
            userAvatar: data.userAvatar || '',
            text: data.text || '',
            matchTitle: data.matchTitle,
            predictionTip: data.predictionTip,
            timestamp: data.timestamp || Date.now()
          });
        });
        setMessages(loaded);
      }, (err) => {
        console.warn("[Community Feed Sync Notice]", err);
      });

      return () => unsubscribe();
    } catch (e) {
      console.warn("Firestore subscription notice", e);
    }
  }, []);

  // Real-time listener for system updates
  useEffect(() => {
    try {
      const updatesRef = collection(db, 'app_updates');
      const q = query(updatesRef, orderBy('timestamp', 'desc'), limit(10));

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const loaded: AppAnnouncement[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          loaded.push({
            id: docSnap.id,
            title: data.title || 'Mise à jour PredicmasterA',
            content: data.content || '',
            version: data.version || 'v3.1',
            timestamp: data.timestamp || Date.now()
          });
        });
        setAnnouncements(loaded);
      }, (err) => {
        console.warn("[Updates Sync Notice]", err);
      });

      return () => unsubscribe();
    } catch (e) {
      console.warn("Firestore updates notice", e);
    }
  }, []);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    if (!currentUser) {
      toasts.warning("Connexion requise", "Veuillez vous connecter avec votre compte Google pour publier un message.");
      return;
    }

    setIsPosting(true);
    try {
      const msgId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const docRef = doc(db, 'community_feed', msgId);

      await setDoc(docRef, {
        userId: currentUser.uid,
        userName: currentUser.displayName || 'Utilisateur PredicmasterA',
        userAvatar: currentUser.photoURL || '',
        text: inputText.trim(),
        matchTitle: matchTipInput.trim() || undefined,
        timestamp: Date.now()
      });

      setInputText('');
      setMatchTipInput('');
      toasts.success("Message publié !", "Votre message a été diffusé en direct à la communauté.");
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'community_feed');
      toasts.error("Erreur de publication", "Impossible d'envoyer le message.");
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-4xl mx-auto space-y-6"
      id="community-updates-view"
    >
      {/* Header */}
      <div className="bg-[#16191E] border border-white/10 rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-400 text-xs font-mono font-bold mb-2">
            <Radio className="w-3.5 h-3.5" />
            <span>COMMUNICATION REALTIME & MISES A JOUR EN DIRECT</span>
          </div>
          <h2 className="text-2xl font-black text-white uppercase italic tracking-tight">
            Communauté & Mises à Jour
          </h2>
          <p className="text-xs text-white/50 font-bold mt-1">
            Échangez des tuyaux de paris, des Value Bets et recevez les mises à jour système en temps réel.
          </p>
        </div>

        {/* Sub-tab switcher */}
        <div className="flex bg-black/40 p-1 rounded-2xl border border-white/10 shrink-0">
          <button
            onClick={() => setActiveSubTab('chat')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase transition-all ${
              activeSubTab === 'chat'
                ? 'bg-orange-500 text-black shadow-lg shadow-orange-500/20'
                : 'text-white/40 hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Chat En Direct</span>
          </button>
          <button
            onClick={() => setActiveSubTab('announcements')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase transition-all ${
              activeSubTab === 'announcements'
                ? 'bg-orange-500 text-black shadow-lg shadow-orange-500/20'
                : 'text-white/40 hover:text-white'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Nouveautés</span>
          </button>
        </div>
      </div>

      {/* CHAT EN DIRECT TAB */}
      {activeSubTab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Messages Stream */}
          <div className="lg:col-span-8 bg-[#16191E] border border-white/10 rounded-3xl p-6 flex flex-col h-[500px]">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-white/5">
              <span className="text-xs font-mono font-bold text-white/40 uppercase">
                Flux en Direct ({messages.length} messages)
              </span>
              <span className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                <span>Firestore Sync Actif</span>
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-2 no-scrollbar">
              {messages.length === 0 ? (
                <div className="text-center py-20 text-white/30 text-xs font-mono">
                  Aucun message partagé pour le moment. Soyez le premier à publier un tuyau !
                </div>
              ) : (
                messages.map((msg) => (
                  <div key={msg.id} className="bg-black/30 border border-white/5 rounded-2xl p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        {msg.userAvatar ? (
                          <img src={msg.userAvatar} alt="" className="w-6 h-6 rounded-full border border-white/10" />
                        ) : (
                          <div className="w-6 h-6 rounded-full bg-orange-500/20 text-orange-400 flex items-center justify-center font-bold text-[10px]">
                            {msg.userName.substring(0, 2).toUpperCase()}
                          </div>
                        )}
                        <span className="text-xs font-black text-white">{msg.userName}</span>
                      </div>
                      <span className="text-[10px] font-mono text-white/30">
                        {new Date(msg.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    {msg.matchTitle && (
                      <div className="inline-block px-2.5 py-0.5 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-400 text-[10px] font-mono font-bold">
                        📌 {msg.matchTitle}
                      </div>
                    )}

                    <p className="text-xs text-white/80 leading-relaxed font-medium">
                      {msg.text}
                    </p>
                  </div>
                ))
              )}
            </div>

            {/* Input Form */}
            <form onSubmit={handleSendMessage} className="mt-4 pt-4 border-t border-white/5 space-y-3">
              <input
                type="text"
                value={matchTipInput}
                onChange={(e) => setMatchTipInput(e.target.value)}
                placeholder="Optionnel : Match ou Sélection (ex. Real Madrid vs Barcelona)"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500/60 placeholder:text-white/20"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Partagez un tuyau, une cote ou une analyse..."
                  className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-orange-500/60 placeholder:text-white/20"
                />
                <button
                  type="submit"
                  disabled={isPosting || !inputText.trim()}
                  className="bg-orange-500 hover:bg-orange-400 text-black px-5 py-3 rounded-xl font-black uppercase text-xs transition-all disabled:opacity-30 flex items-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Publier</span>
                </button>
              </div>
            </form>
          </div>

          {/* Guidelines Box */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-[#16191E] border border-white/10 rounded-3xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-orange-400 text-xs font-black uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4" />
                <span>Architecture Légère</span>
              </div>
              <p className="text-xs text-white/60 leading-relaxed font-medium">
                Cette messagerie s'appuie directement sur les écouteurs WebSockets natifs de Firebase Firestore (`onSnapshot`).
              </p>
              <ul className="text-[11px] text-white/50 space-y-2 list-disc list-inside">
                <li><strong>Zéro surcharge serveur</strong> : Fonctionne en serverless réactif.</li>
                <li><strong>Mise à jour sous 100ms</strong> : Synchro instantanée entre tous les clients.</li>
                <li><strong>Mise en cache hors-ligne</strong> : Vos derniers messages restent lisibles sans connexion.</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ANNOUNCEMENTS TAB */}
      {activeSubTab === 'announcements' && (
        <div className="bg-[#16191E] border border-white/10 rounded-3xl p-6 space-y-4">
          <h3 className="text-sm font-black uppercase text-white tracking-wider mb-4">
            Mises à Jour & Nouveautés Système
          </h3>

          {announcements.length === 0 ? (
            <div className="space-y-4">
              <div className="bg-black/30 border border-white/5 rounded-2xl p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-orange-400">PredicmasterA v5.0 Totals-Only</span>
                  <span className="text-[10px] font-mono text-white/30">Aujourd'hui</span>
                </div>
                <h4 className="text-sm font-bold text-white">
                  Protocole Exclusif Totaux (Over/Under) 6 Sports & Gemini 4 Hydrogen
                </h4>
                <p className="text-xs text-white/70 leading-relaxed">
                  • Analyse multi-sports : Football, Hockey, Basketball, Handball, Rugby & Tennis.<br />
                  • Bi-Bases (10m Consécutifs + 6m Lieu/Surface) & Double Validation FCD/Normale.<br />
                  • Cotes appariées No-Vig, Kelly 1/4 & Monte-Carlo (10 000 tirages).<br />
                  • Sélection directe des vrais matchs à venir avec cotes Over/Under.
                </p>
              </div>
            </div>
          ) : (
            announcements.map((item) => (
              <div key={item.id} className="bg-black/30 border border-white/5 rounded-2xl p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-orange-400">{item.title} ({item.version})</span>
                  <span className="text-[10px] font-mono text-white/30">
                    {new Date(item.timestamp).toLocaleDateString('fr-FR')}
                  </span>
                </div>
                <p className="text-xs text-white/70 leading-relaxed font-medium">
                  {item.content}
                </p>
              </div>
            ))
          )}
        </div>
      )}
    </motion.div>
  );
};
