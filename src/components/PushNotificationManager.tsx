import React, { useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { useToast } from '../context/ToastContext';

export const PushNotificationManager: React.FC = () => {
  const [subscribed, setSubscribed] = useState(false);
  const { success, error } = useToast();

  const handleToggle = () => {
    if (!subscribed) {
      if ('Notification' in window) {
        Notification.requestPermission().then((permission) => {
          if (permission === 'granted') {
            setSubscribed(true);
            success("Notifications push activées avec succès !");
            new Notification("PredicmasterA", { body: "Vous recevrez désormais les alertes de paris en direct !" });
          } else {
            error("Permission de notification refusée.");
          }
        });
      } else {
        error("Votre navigateur ne supporte pas les notifications push.");
      }
    } else {
      setSubscribed(false);
      success("Notifications push désactivées.");
    }
  };

  return (
    <div className="bg-[#16191E] border border-white/10 rounded-3xl p-6 flex items-center justify-between shadow-xl">
      <div className="flex items-center gap-4">
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border ${subscribed ? 'bg-orange-500/10 border-orange-500/30 text-orange-500' : 'bg-white/5 border-white/10 text-white/40'}`}>
          {subscribed ? <Bell className="w-6 h-6 animate-bounce" /> : <BellOff className="w-6 h-6" />}
        </div>
        <div>
          <h4 className="font-black uppercase tracking-tight text-sm">Notifications Push & Alertes Live</h4>
          <p className="text-xs text-white/40 font-bold mt-0.5">Recevez des alertes en temps réel sur les matchs et cotes.</p>
        </div>
      </div>
      <button
        onClick={handleToggle}
        className={`px-6 py-3 rounded-2xl font-black uppercase text-xs tracking-widest transition-all ${
          subscribed 
            ? 'bg-orange-500 text-black shadow-[0_0_15px_rgba(249,115,22,0.3)]' 
            : 'bg-white/5 hover:bg-white/10 border border-white/10 text-white'
        }`}
      >
        {subscribed ? 'Activé' : 'Activer'}
      </button>
    </div>
  );
};
