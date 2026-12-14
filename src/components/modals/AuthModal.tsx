import React, { FormEvent, useEffect, useState } from 'react';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, User } from 'firebase/auth';
import { Chrome, Github, Loader2, LockKeyhole, Mail, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { auth, githubProvider, googleProvider } from '../../firebase';

type AuthMode = 'signin' | 'signup' | 'reset';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (user: User) => void;
}

const getAuthErrorMessage = (error: unknown): string => {
  const code = error && typeof error === 'object' && 'code' in error
    ? String(error.code)
    : '';

  switch (code) {
    case 'auth/unauthorized-domain':
      return "Ce domaine n'est pas autorisé dans Firebase. Ajoutez predictmaster-a.vercel.app à Authentication > Paramètres > Domaines autorisés.";
    case 'auth/operation-not-allowed':
      return "Cette méthode n'est pas activée dans Firebase Authentication. Activez le fournisseur correspondant dans la console Firebase.";
    case 'auth/account-exists-with-different-credential':
      return "Un compte utilise déjà cette adresse avec une autre méthode. Connectez-vous d'abord avec cette méthode.";
    case 'auth/popup-blocked':
      return "La fenêtre de connexion a été bloquée. Autorisez les fenêtres pop-up pour ce site et réessayez.";
    case 'auth/popup-closed-by-user':
      return "La fenêtre de connexion a été fermée avant la fin.";
    case 'auth/cancelled-popup-request':
      return "Une autre tentative de connexion est déjà en cours.";
    case 'auth/email-already-in-use':
      return "Cette adresse e-mail a déjà un compte. Connectez-vous ou réinitialisez votre mot de passe.";
    case 'auth/invalid-email':
      return "L'adresse e-mail n'est pas valide.";
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return "Adresse e-mail ou mot de passe incorrect.";
    case 'auth/weak-password':
      return "Choisissez un mot de passe d'au moins 6 caractères.";
    case 'auth/too-many-requests':
      return "Trop de tentatives. Patientez avant de réessayer.";
    case 'auth/network-request-failed':
      return "Connexion réseau impossible. Vérifiez Internet puis réessayez.";
    case 'auth/invalid-api-key':
      return "La configuration Firebase du site est invalide. Contactez l'administrateur.";
    default:
      return error instanceof Error ? error.message : "La connexion a échoué. Vérifiez la configuration Firebase et réessayez.";
  }
};

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onSuccess }) => {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setMode('signin');
      setEmail('');
      setPassword('');
      setErrorMessage('');
    }
  }, [open]);

  const completeSignIn = (user: User) => {
    setErrorMessage('');
    onSuccess(user);
  };

  const handleProviderSignIn = async (provider: typeof googleProvider | typeof githubProvider) => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      const credential = await signInWithPopup(auth, provider);
      completeSignIn(credential.user);
    } catch (error) {
      setErrorMessage(getAuthErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsLoading(true);
    setErrorMessage('');
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, email.trim());
        setErrorMessage("Si un compte correspond à cette adresse, un lien de réinitialisation vient d'être envoyé.");
        return;
      }

      const credential = mode === 'signup'
        ? await createUserWithEmailAndPassword(auth, email.trim(), password)
        : await signInWithEmailAndPassword(auth, email.trim(), password);
      completeSignIn(credential.user);
    } catch (error) {
      setErrorMessage(getAuthErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  const title = mode === 'signup' ? 'Créer un compte' : mode === 'reset' ? 'Réinitialiser le mot de passe' : 'Connexion à PredicmasterA';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isLoading) onClose();
          }}
        >
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#11151c] p-6 shadow-2xl"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="auth-modal-title" className="text-lg font-bold text-white">{title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-white/50">
                  Connectez-vous avec Google, GitHub ou votre adresse e-mail.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={isLoading}
                aria-label="Fermer"
                className="rounded-lg p-2 text-white/50 hover:bg-white/10 hover:text-white disabled:opacity-40"
              >
                <X size={18} />
              </button>
            </div>

            {mode !== 'reset' && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => handleProviderSignIn(googleProvider)}
                  disabled={isLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 hover:bg-gray-100 disabled:opacity-50"
                >
                  {isLoading ? <Loader2 size={17} className="animate-spin" /> : <Chrome size={17} />}
                  Continuer avec Google
                </button>
                <button
                  type="button"
                  onClick={() => handleProviderSignIn(githubProvider)}
                  disabled={isLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#1d232c] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#272f3a] disabled:opacity-50"
                >
                  {isLoading ? <Loader2 size={17} className="animate-spin" /> : <Github size={17} />}
                  Continuer avec GitHub
                </button>
                <div className="flex items-center gap-3 py-1 text-[10px] uppercase tracking-widest text-white/30">
                  <span className="h-px flex-1 bg-white/10" />
                  ou par e-mail
                  <span className="h-px flex-1 bg-white/10" />
                </div>
              </div>
            )}

            <form onSubmit={handleEmailSubmit} className="space-y-3">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-white/70">Adresse e-mail</span>
                <span className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3">
                  <Mail size={16} className="text-white/35" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="w-full bg-transparent py-2.5 text-sm text-white outline-none placeholder:text-white/25"
                    placeholder="nom@exemple.com"
                  />
                </span>
              </label>

              {mode !== 'reset' && (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-white/70">Mot de passe</span>
                  <span className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3">
                    <LockKeyhole size={16} className="text-white/35" />
                    <input
                      type="password"
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      minLength={mode === 'signup' ? 6 : undefined}
                      required
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className="w-full bg-transparent py-2.5 text-sm text-white outline-none placeholder:text-white/25"
                      placeholder="6 caractères minimum"
                    />
                  </span>
                </label>
              )}

              {errorMessage && (
                <p role="status" className="rounded-lg border border-orange-500/20 bg-orange-500/10 p-3 text-xs leading-relaxed text-orange-200">
                  {errorMessage}
                </p>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-black hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isLoading && <Loader2 size={16} className="animate-spin" />}
                {mode === 'signup' ? 'Créer mon compte' : mode === 'reset' ? 'Envoyer le lien' : 'Se connecter par e-mail'}
              </button>
            </form>

            <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs">
              {mode === 'signin' && (
                <>
                  <button type="button" onClick={() => { setMode('signup'); setErrorMessage(''); }} className="text-orange-300 hover:text-orange-200">
                    Créer un compte
                  </button>
                  <button type="button" onClick={() => { setMode('reset'); setErrorMessage(''); }} className="text-white/50 hover:text-white">
                    Mot de passe oublié ?
                  </button>
                </>
              )}
              {mode !== 'signin' && (
                <button type="button" onClick={() => { setMode('signin'); setErrorMessage(''); }} className="text-orange-300 hover:text-orange-200">
                  Retour à la connexion
                </button>
              )}
            </div>
            <p className="mt-5 text-center text-[10px] leading-relaxed text-white/30">
              La connexion Vercel sert à gérer le déploiement, pas les comptes PredicmasterA.
            </p>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
