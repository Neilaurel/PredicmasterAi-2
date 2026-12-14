import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronLeft, ChevronRight, XCircle, GraduationCap } from 'lucide-react';

interface CourseProps {
  onClose: () => void;
}

const chapters = [
  {
    id: 0,
    tag: "Introduction",
    title: "Protocole Strict Totals-Only",
    lead: "Analyse quantitative exclusive des marchés Over/Under (Communs & Individuels) sur 6 sports, par période et temps réglementaire.",
    content: <Introduction />
  },
  {
    id: 1,
    tag: "Partie 1",
    title: "Cotes Appariées & No-Vig",
    lead: "Extraire la marge bookmaker sur une paire Over/Under d'un même opérateur pour calculer la vraie probabilité implicite.",
    content: <Chapter1 />
  },
  {
    id: 2,
    tag: "Partie 2",
    title: "Collecte & Exclusion de Biais",
    lead: "Base 10m consécutifs + Base 6m Lieu/Surface, exclusion des amicaux et coupes contre équipes inférieures, contrôle MT1/MT2.",
    content: <Chapter2 />
  },
  {
    id: 3,
    tag: "Partie 3",
    title: "Bi-Bases & Modèles Mathématiques",
    lead: "Équipondération 0.5/0.5, FCD-Convolution (Foot/Hockey), Loi Normale analytique (Basket/Hand/Rugby/Tennis) et Double Validation.",
    content: <Chapter3 />
  },
  {
    id: 4,
    tag: "Partie 4",
    title: "Grille Qualitative Chiffrée (Q²)",
    lead: "Zéro texte sans chiffres : xG/xGA, % G+A des absents, gardien titulaire, heures de repos, distance et météo/surface.",
    content: <Chapter4 />
  },
  {
    id: 5,
    tag: "Partie 5",
    title: "Filtrage Tier 1/2/3 & Kelly 1/4",
    lead: "Règles strictes d'acceptation (Cote ≥ 1.25, Bi-Bases, Edge No-Vig > 0%), paris simples obligatoires et gestion du NO BET.",
    content: <Chapter5 />
  }
];

function Introduction() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "6 Sports Couverts", color: "bg-emerald-500" },
          { label: "Totaux Uniquement", color: "bg-blue-500" },
          { label: "Bi-Bases 10m & 6m", color: "bg-orange-500" },
          { label: "Zéro Combiné / 1X2", color: "bg-purple-500" },
        ].map((item, i) => (
          <div key={i} className={`${item.color} p-4 rounded-2xl text-center shadow-lg`}>
            <div className="text-[10px] font-black uppercase text-white/90">{item.label}</div>
          </div>
        ))}
      </div>
      <div className="bg-white/5 border border-white/10 p-6 rounded-3xl space-y-4">
        <h3 className="text-xl font-black uppercase tracking-tight text-white">Plan du Protocole</h3>
        <div className="space-y-2">
          {chapters.slice(1).map((ch) => (
            <div key={ch.id} className="flex items-center gap-4 p-3 bg-white/5 rounded-xl border border-white/5 hover:border-orange-500/30 transition-all group">
              <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center font-black text-black text-xs shrink-0">{ch.id}</div>
              <div>
                <div className="text-xs font-black text-white uppercase group-hover:text-orange-500 transition-colors">{ch.title}</div>
                <div className="text-[10px] text-white/40">{ch.lead}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Chapter1() {
  const [overOdd, setOverOdd] = useState(1.92);
  const [underOdd, setUnderOdd] = useState(1.90);
  const pOverRaw = 1 / Math.max(1.01, overOdd);
  const pUnderRaw = 1 / Math.max(1.01, underOdd);
  const sumRaw = pOverRaw + pUnderRaw;
  const noVigOver = ((pOverRaw / sumRaw) * 100).toFixed(1);
  const margin = ((sumRaw - 1) * 100).toFixed(2);

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h3 className="text-lg font-black uppercase text-orange-500">1.1 Appariement Strict Over / Under</h3>
        <p className="text-sm text-white/70">
          On relève toujours <strong>Over</strong> et <strong>Under</strong> d'une même ligne et d'une même période (TR, 1MT, 2MT, P1 ou Sets) chez un <strong>même bookmaker</strong> (Pinnacle/sharp en priorité).
        </p>
        <div className="bg-blue-500/10 border border-blue-500/20 p-6 rounded-3xl space-y-4">
          <div className="text-[10px] font-black uppercase text-blue-400">Calculateur No-Vig Instantané</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
            <div>
              <label className="text-[10px] uppercase font-bold text-white/50 block mb-1">Cote Over</label>
              <input type="number" step="0.01" value={overOdd} onChange={(e) => setOverOdd(Number(e.target.value))} className="bg-white/5 border border-white/10 rounded-xl p-3 text-xl font-black text-white w-full" />
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-white/50 block mb-1">Cote Under</label>
              <input type="number" step="0.01" value={underOdd} onChange={(e) => setUnderOdd(Number(e.target.value))} className="bg-white/5 border border-white/10 rounded-xl p-3 text-xl font-black text-white w-full" />
            </div>
            <div className="bg-black/40 p-3 rounded-xl border border-white/10 text-center">
              <div className="text-[10px] text-white/40 uppercase font-bold">Proba No-Vig Over</div>
              <div className="text-2xl font-black text-emerald-400">{noVigOver}%</div>
              <div className="text-[10px] text-white/40">Marge : {margin}%</div>
            </div>
          </div>
        </div>
      </section>

      <div className="bg-orange-500/10 border border-orange-500/20 p-6 rounded-3xl">
        <div className="text-[10px] font-black uppercase text-orange-500 mb-2">Formule d'Edge No-Vig</div>
        <div className="text-lg font-black text-white mb-2">Edge (%) = ((Proba Modèle / Proba No-Vig) - 1) × 100 ou (Proba Modèle × Cote) - 100</div>
        <p className="text-xs text-white/60">Un pari n'est qualifiable que si la cote est &ge; 1.25 et l'Edge No-Vig positif sur les deux bases.</p>
      </div>
    </div>
  );
}

function Chapter2() {
  return (
    <div className="space-y-6">
      <div className="bg-white/5 border border-white/10 p-6 rounded-3xl space-y-3">
        <h3 className="text-lg font-black uppercase text-orange-500">2.1 Deux Échantillons Complémentaires</h3>
        <ul className="text-xs text-white/75 space-y-2 list-disc list-inside">
          <li><strong>Base 10m</strong> : 10 derniers matchs officiels consécutifs toutes compétitions confondues (#1 plus récent à #10).</li>
          <li><strong>Base 6m Lieu / Surface</strong> : 6 derniers matchs à domicile (receveur) et 6 à l'extérieur (visiteur), ou 6 sur la même surface au Tennis.</li>
          <li><strong>H2H récent</strong> : 5 à 6 derniers affrontements &lt; 36 mois. En deçà de 2 matchs récents, mention explicite « H2H insuffisant / Obsolète ».</li>
        </ul>
      </div>

      <div className="bg-red-500/10 border border-red-500/20 p-6 rounded-3xl space-y-2">
        <h4 className="text-xs font-black uppercase text-red-400">Règle Zéro Hallucination par Période</h4>
        <p className="text-xs text-white/70">
          On vérifie systématiquement 1M + 2M = TM et 1E + 2E = TE (hors prolongations et tirs au but). Si une mi-temps est introuvable, inscrire strictement <strong>N/A</strong> et exclure le match du calcul de cette période (ne jamais diviser FT par 2).
        </p>
      </div>
    </div>
  );
}

function Chapter3() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white/5 border border-white/10 p-5 rounded-2xl space-y-2">
          <h4 className="text-xs font-black uppercase text-orange-400">Football &amp; Hockey</h4>
          <p className="text-xs text-white/70">
            Fréquences Cumulées Décroissantes (FCD) croisées par convolution exacte, doublées d'un contrôle paramétrique (Poisson si ID &le; 1.15, Binomiale Négative NB2 si ID &gt; 1.15).
          </p>
        </div>
        <div className="bg-white/5 border border-white/10 p-5 rounded-2xl space-y-2">
          <h4 className="text-xs font-black uppercase text-cyan-400">Basket, Hand, Rugby &amp; Tennis</h4>
          <p className="text-xs text-white/70">
            Loi Normale analytique (CDF d'Abramowitz &amp; Stegun sur somme et variance combinée) croisée avec le contrôle empirique sur les totaux observés par période.
          </p>
        </div>
      </div>

      <div className="bg-white/5 border border-white/10 p-6 rounded-3xl">
        <h4 className="text-xs font-black uppercase text-white mb-2">Équipondération Sans Poids Arbitraires</h4>
        <p className="text-xs text-white/70">
          λ_Dom = 0.5 × Moyenne Marquée Dom + 0.5 × Moyenne Encaissée Ext. Aucune pondération subjective de récence n'est injectée dans le moteur.
        </p>
      </div>
    </div>
  );
}

function Chapter4() {
  return (
    <div className="space-y-6">
      <div className="bg-orange-500/10 border border-orange-500/20 p-6 rounded-3xl">
        <h3 className="text-sm font-black uppercase text-orange-400 mb-2">Règle d'Or : Chiffres Vérifiés ou NC</h3>
        <p className="text-xs text-white/75 leading-relaxed">
          Chaque facteur contextuel de la grille Q² doit être sourcé par URL : xG/xGA par match, contribution offensive (% G+A ou pts/m) des absents majeurs, statut du gardien titulaire, heures de repos exactes Dom vs Ext, matchs joués sur 14j/30j, distance de déplacement en km et météo/surface.
        </p>
      </div>
    </div>
  );
}

function Chapter5() {
  return (
    <div className="space-y-6">
      <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-white/10 text-white/40 font-black uppercase">
            <tr><th className="p-3">Tier</th><th className="p-3">Critères Exigés</th><th className="p-3">Action</th></tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            <tr><td className="p-3 font-black text-emerald-400">Tier 1</td><td className="p-3">Bi-Bases + Double Validation + Edge No-Vig élevé + Cote &ge; 1.25</td><td className="p-3">Pari Simple (Kelly 1/4)</td></tr>
            <tr><td className="p-3 font-black text-orange-400">Tier 2</td><td className="p-3">Bi-Bases + Double Validation + Edge No-Vig positif + Cote &ge; 1.25</td><td className="p-3">Pari Simple modéré</td></tr>
            <tr><td className="p-3 font-black text-blue-400">Tier 3</td><td className="p-3">Bi-Bases + Edge positif marginal</td><td className="p-3">Exposition minimale</td></tr>
            <tr className="bg-red-500/10"><td className="p-3 font-black text-red-400">Rejet</td><td className="p-3">Edge &le; 0%, divergence Bi-Bases ou Cote &lt; 1.25</td><td className="p-3 font-black">NO BET strict</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Course({ onClose }: CourseProps) {
  const [currentChapter, setCurrentChapter] = useState(() => {
    try {
      const saved = localStorage.getItem('smartpick_course_chapter');
      return saved ? Math.min(chapters.length - 1, Math.max(0, parseInt(saved, 10))) : 0;
    } catch {
      return 0;
    }
  });

  const changeChapter = (idx: number) => {
    const validIdx = Math.min(chapters.length - 1, Math.max(0, idx));
    setCurrentChapter(validIdx);
    try {
      localStorage.setItem('smartpick_course_chapter', validIdx.toString());
    } catch (e) {
      console.warn("Failed to persist course chapter", e);
    }
  };

  const chapter = chapters[currentChapter];
  const progress = ((currentChapter + 1) / chapters.length) * 100;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="max-w-4xl mx-auto"
    >
      <div className="bg-[#16191E] border border-white/10 rounded-[2.5rem] overflow-hidden shadow-2xl">
        <div className="relative h-48 bg-gradient-to-br from-orange-500 to-orange-600 p-8 flex flex-col justify-end">
          <button onClick={onClose} className="absolute top-6 right-6 p-2 bg-black/20 hover:bg-black/40 rounded-full transition-colors">
            <XCircle className="w-6 h-6 text-white" />
          </button>
          <div className="flex items-center gap-3 mb-2">
            <GraduationCap className="w-6 h-6 text-black" />
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-black/60">Académie Totals-Only</span>
          </div>
          <h1 className="text-3xl font-black text-white uppercase tracking-tighter italic">Formation Protocole Over/Under</h1>
          <div className="absolute bottom-0 left-0 w-full h-1.5 bg-black/10">
            <motion.div initial={{ width: 0 }} animate={{ width: `${progress}%` }} className="h-full bg-white" />
          </div>
        </div>

        <div className="p-8 md:p-12">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentChapter}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-orange-500 mb-2 block">{chapter.tag}</span>
                <h2 className="text-4xl font-black text-white uppercase tracking-tighter mb-4">{chapter.title}</h2>
                <p className="text-lg text-white/40 font-medium leading-relaxed italic border-l-2 border-orange-500/30 pl-6">{chapter.lead}</p>
              </div>

              <div className="pt-8 border-t border-white/5">
                {chapter.content}
              </div>
            </motion.div>
          </AnimatePresence>

          <div className="mt-12 pt-8 border-t border-white/5 flex items-center justify-between">
            <button
              onClick={() => changeChapter(currentChapter - 1)}
              disabled={currentChapter === 0}
              className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-white/40 hover:text-white disabled:opacity-0 transition-all cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" /> Précédent
            </button>

            <div className="flex gap-1">
              {chapters.map((_, i) => (
                <button
                  key={i}
                  onClick={() => changeChapter(i)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${i === currentChapter ? 'bg-orange-500 w-4' : 'bg-white/10 w-1.5 hover:bg-white/30'}`}
                  title={`Aller au chapitre ${i + 1}`}
                />
              ))}
            </div>

            <button
              onClick={() => currentChapter < chapters.length - 1 ? changeChapter(currentChapter + 1) : onClose()}
              className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-orange-500 hover:text-orange-400 transition-all cursor-pointer"
            >
              {currentChapter === chapters.length - 1 ? 'Terminer' : 'Suivant'} <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
