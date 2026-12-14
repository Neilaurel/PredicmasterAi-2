import requests
from bs4 import BeautifulSoup
import urllib3
import time

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

class WebCollector:
    def __init__(self, timeout=10, retries=3):
        self.timeout = timeout
        self.retries = retries
        self.headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
            "Accept-Language": "fr,fr-FR;q=0.8,en-US;q=0.5,en;q=0.3"
        }

    def fetch_url(self, url):
        # Télécharge le contenu HTML avec gestion de retries.
        for attempt in range(self.retries):
            try:
                response = requests.get(url, headers=self.headers, timeout=self.timeout, verify=False)
                if response.status_code == 200:
                    return response.text
                print(f"⚠️ Tentative {attempt+1}/{self.retries} échouée avec le code statut: {response.status_code}")
            except requests.RequestException as e:
                print(f"⚠️ Erreur lors de la tentative {attempt+1}/{self.retries} : {e}")
            time.sleep(1.5)
        return None

    def extract_clean_text(self, html_content):
        # Nettoie le HTML pour n'extraire que le contenu textuel pertinent.
        if not html_content:
            return ""

        soup = BeautifulSoup(html_content, 'html.parser')

        # Supprimer les balises inutiles qui encombrent les tokens
        for element in soup(["script", "style", "nav", "footer", "header", "aside", "form"]):
            element.decompose()

        # Récupérer le titre principal
        title = soup.title.string if soup.title else "Sans titre"

        # Récupérer les paragraphes et les titres importants
        paragraphs = []
        for tag in soup.find_all(['h1', 'h2', 'h3', 'p']):
            text = tag.get_text().strip()
            if len(text) > 10:
                paragraphs.append(text)

        clean_text = f"Titre: {title}\n\n" + "\n".join(paragraphs)
        return clean_text

    def scrape(self, url):
        # Méthode principale pour scraper une URL de manière propre.
        html = self.fetch_url(url)
        if html:
            return self.extract_clean_text(html)
        return "Impossible de récupérer le contenu de cette URL."
