import axios from 'axios';
import { linkWithPopup, reauthenticateWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import { auth, db, googleSheetsProvider, handleFirestoreError, OperationType } from '../firebase';
import { AnalysisResult } from '../types';

let cachedGoogleToken: string | null = null;
let cachedGoogleTokenUserId: string | null = null;

export const getOrRequestGoogleToken = async (): Promise<string> => {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error("Utilisateur non authentifié.");

  try {
    if (cachedGoogleToken && cachedGoogleTokenUserId === currentUser.uid) {
      return cachedGoogleToken;
    }

    cachedGoogleToken = null;
    cachedGoogleTokenUserId = null;
    const hasGoogleProvider = currentUser.providerData.some(
      (provider) => provider.providerId === GoogleAuthProvider.PROVIDER_ID
    );
    const result = hasGoogleProvider
      ? await reauthenticateWithPopup(currentUser, googleSheetsProvider)
      : await linkWithPopup(currentUser, googleSheetsProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedGoogleToken = credential.accessToken;
      cachedGoogleTokenUserId = currentUser.uid;
      return credential.accessToken;
    }
    throw new Error("Impossible d'obtenir le jeton d'accès Google.");
  } catch (err: any) {
    console.error("Error getting Google token:", err);
    throw new Error("Veuillez vous connecter avec votre compte Google et autoriser l'accès à vos feuilles de calcul.");
  }
};

export const syncAnalysisToSheets = async (
  analysis: AnalysisResult
): Promise<{ spreadsheetId: string; url: string }> => {
  if (!auth.currentUser) throw new Error("Utilisateur non authentifié.");
  const token = await getOrRequestGoogleToken();
  const response = await axios.post('/api/sheets/setup', {
    title: `${analysis.match.homeTeam} vs ${analysis.match.awayTeam}`,
    data: analysis.quantitativeData
  }, {
    headers: { Authorization: `Bearer ${token}` }
  });

  const { spreadsheetId, url } = response.data;
  const docRef = doc(db, 'users', auth.currentUser.uid, 'history', analysis.id);
  await updateDoc(docRef, { spreadsheetId, spreadsheetUrl: url });

  return { spreadsheetId, url };
};

export const fetchValuesFromSheets = async (
  spreadsheetId: string
): Promise<any[]> => {
  if (!auth.currentUser) throw new Error("Utilisateur non authentifié.");
  const token = await getOrRequestGoogleToken();
  const response = await axios.get(`/api/sheets/${spreadsheetId}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return response.data.values || [];
};

export const updateFormulaInFirestore = async (
  analysisId: string,
  key: string,
  formula: string,
  currentQuantData: any
): Promise<any> => {
  if (!auth.currentUser) throw new Error("Utilisateur non authentifié.");
  const updatedQuantData = {
    ...currentQuantData,
    metricFormulas: {
      ...currentQuantData?.metricFormulas,
      [key]: formula
    }
  };

  try {
    const docRef = doc(db, 'users', auth.currentUser.uid, 'history', analysisId);
    await updateDoc(docRef, { quantitativeData: updatedQuantData });
    return updatedQuantData;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'history');
    throw error;
  }
};
