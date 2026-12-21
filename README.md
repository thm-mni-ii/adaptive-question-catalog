# Adaptive Question Catalog

Adaptiver Fragenkatalog zum Erstellen und Bearbeiten von Fragen sowie zum
Üben und Auswerten von Lernversuchen. Das Projekt besteht aus einem
Vue-3-/Vuetify-Frontend mit Vite, einer TypeScript-/Express-API und MongoDB.
Die Anmeldung erfolgt über das Feedbacksystem (FBS): direkt per OpenID Connect
mit PKCE oder innerhalb des FBS per iFrame-Token-Bridge.

## Projektstruktur

| Pfad | Inhalt |
| --- | --- |
| `web/` | Frontend und nginx-Produktionsimage |
| `api/backend/v2/` | Backend |
| `docker-compose.yaml` | Lokale API und MongoDB |
| `k3s-portainer.yaml` | Kubernetes-Manifest für Portainer / k3s |

## Lokal einrichten

Voraussetzungen sind Node.js 22 mit npm, Docker mit Docker Compose und für
die Anmeldung eine laufende FBS-Instanz mit Web Shell und Identity-Service.
Die lokale Konfiguration erwartet die FBS-Web-Shell unter
`http://localhost:8083`.
Das FBS wird separat gemäß seiner eigenen Installationsanleitung eingerichtet.

### 1. API und MongoDB mit Docker Compose starten

Im Root-Verzeichnis dieses Repositories:

```sh
docker compose up -d --build
docker compose ps
```

Compose startet API und MongoDB mit lokalen Ports und benannten Volumes.

| Dienst | Lokale Adresse |
| --- | --- |
| API v2 | http://localhost:3001/api_v2/ |
| API-Healthcheck | http://localhost:3001/health |
| MongoDB | `mongodb://localhost:27019`, Datenbank `QCM_v2` |

Die lokale Konfiguration für API und Webfrontend steht in
[docker-compose.yaml](docker-compose.yaml). Vite leitet `/api_v2` an die
lokale API auf Port 3001 weiter.
Aus dem API-Container wird das FBS über `host.docker.internal` erreicht;
`JWT_ISSUER` bleibt die öffentliche FBS-Adresse `http://localhost:8083`.

Logs anzeigen und Dienste stoppen:

```sh
docker compose logs -f api
docker compose down
```

`docker compose down` behält die Datenbank-Volumes bei.

### 2. Webfrontend lokal starten

In einem zweiten Terminal im Repository:

```sh
cd web
npm ci
npm run dev
```

Das Frontend läuft unter http://localhost:8086/. Beim Start liest Vite die
öffentliche FBS-Adresse und Client-ID aus der lokalen Compose-Konfiguration.

### 3. Anwendung im FBS registrieren

Als FBS-Administrator unter `http://localhost:8083/admin/apps` einen Provider
mit diesen Einstellungen anlegen:

| Einstellung | Lokaler Wert |
| --- | --- |
| ID / OIDC-Client-ID | `adaptive-question-catalog` |
| Titel | Adaptive Question Catalog |
| Icon | `mdi-school` |
| Entry-URL | `http://localhost:8086/` |
| Einbettung | `IFRAME` oder `EXTERNAL` |
| OIDC | aktiviert |
| Client-Typ | `PUBLIC` mit PKCE |
| Redirect-URI | `http://localhost:8086/oauth2/callback` |
| Scopes | `openid`, `profile`, `email` |
| Aktiv / Navigation | aktiviert |
| Benötigte globale Rolle | `USER` |

Diese Werte passen zu Compose und Vite; `OIDC_CLIENT_SECRET` bleibt leer.
Die Redirect-URI muss im FBS und in `OIDC_REDIRECT_URIS` exakt übereinstimmen.
Anschließend die Anwendung auf Port 8086 öffnen und den Anmeldebutton nutzen
oder sie in der FBS-Navigation öffnen. Passwörter werden beim FBS eingegeben.

### Mitgelieferter Aufgabenkatalog

Kompetenzen und Aufgaben liegen in
[`catalog.json`](api/backend/v2/src/catalog/catalog.json) und sind Teil des
API-Images. Beim Start importiert die API den Katalog, wenn die Datenbank weder
Aufgaben noch eigene Kompetenzen enthält, lokal wie auf dem Server. Vorhandene
Inhalte werden nie überschrieben oder gelöscht.

Änderungen über die Oberfläche stehen nur in der jeweiligen Datenbank. Eine
geänderte `catalog.json` wirkt nur auf noch leere Datenbanken.

## Webprojekt bauen

Ausgehend vom Repository-Root:

```sh
cd web
npm ci
npm run build
```

Der Befehl führt die Vue-/TypeScript-Typprüfung und den Vite-Produktionsbuild
aus. Das Ergebnis liegt in `web/dist/`.

Das Produktionsimage aus dem Repository-Root bauen:

```sh
docker build -t aqc-web:local ./web
```

Das Image baut das Frontend und liefert es anschließend mit nginx auf Port 80
aus. nginx leitet `/api_v2/` an `api:3001` weiter; der Backend-Dienst muss im
Container-Netzwerk unter diesem Namen erreichbar sein.
Beim Containerstart erzeugt `runtime-config.sh` aus `FBS_HOST_ORIGIN` und
`FBS_PROVIDER_ID` die öffentliche Browserkonfiguration `config.js`.
In Produktion kommen beide Werte aus `aqc-config`. Änderungen werden nach
einem Neustart des Web-Pods wirksam.

## Backend bauen

Das Backend liegt in `api/backend/v2`. Ausgehend vom Repository-Root:

```sh
cd api/backend/v2
npm ci
npm run build
```

TypeScript kompiliert die API nach `api/backend/v2/dist/`. Das gebaute Backend
wird mit `node dist/index.js` gestartet. `npm start` baut es vor dem Start erneut.
Zum Ausführen benötigt die API eine erreichbare MongoDB sowie die Datenbank-
und FBS-Konfiguration aus Compose, bei einem Start auf dem Host mit passenden
Host-Adressen statt Container-Adressen. Der reine Build benötigt keine laufenden
Dienste.

Das Produktionsimage aus dem Repository-Root bauen:

```sh
docker build -t aqc-api:local ./api/backend/v2
```

Das Image enthält die kompilierte API mit Produktionsabhängigkeiten und startet
`node dist/index.js` auf Port 3001. Es benötigt zur Laufzeit insbesondere
`MONGODB_URL`, `MONGODB_DB_NAME`, `JWT_JWKS_URI`, `JWT_ISSUER`,
`OIDC_TOKEN_URI`, `OIDC_CLIENT_ID` und `OIDC_REDIRECT_URIS`.
`OIDC_CLIENT_SECRET` wird nur für einen `CONFIDENTIAL`-Client gesetzt.

## Prüfungen und CI/CD

Das Projekt hat keine automatisierten Tests. Geprüft werden Typen und Builds,
nach `npm ci` im jeweiligen Projektverzeichnis:

| Verzeichnis | Befehl | Prüfung |
| --- | --- | --- |
| `web/` | `npm run build` | Typprüfung und Build |
| `web/` | `npm run type-check:evaluation` | Typprüfung des Auswahlvergleichs |
| `api/backend/v2/` | `npm run build` | Typprüfung und Build |
| `api/backend/v2/` | `npx --no-install tsc --noEmit -p tsconfig.seed.json` | Typprüfung der Hilfsskripte |

Die [CI](.github/workflows/ci.yml) prüft bei Pull Requests sowie Pushes auf
`main` und `dev` Typen, Web- und Backend-Build sowie beide Produktionsimages.
Der [Publish-Workflow](.github/workflows/cd.yml) veröffentlicht bei Pushes auf
`main` die Images `ghcr.io/<owner>/<repo>-api` und
`ghcr.io/<owner>/<repo>-web`, jeweils als `latest` und
`sha-<vollständiger-commit-sha>`. Die Veröffentlichung führt kein Deployment aus.

## Produktion mit Portainer / k3s

[k3s-portainer.yaml](k3s-portainer.yaml) stellt MongoDB mit persistentem
Speicher, API und nginx-Webfrontend sowie einen Traefik-Ingress bereit.
Die Produktion verwendet die durch CI/CD gebauten Images.

1. Image-Pfade und Tags im Manifest setzen. Für reproduzierbare Deployments
   beide Images auf denselben veröffentlichten Commit-Tag festlegen.
   Das veröffentlichte Web-Image wird mit dem Basispfad `/aqc/` gebaut.
2. Der Ingress verwendet den bestehenden Host `ikarus.mni.thm.de` und den
   Prefix `/aqc`. Die Traefik-Middleware `strip-aqc` entfernt den Prefix
   beim Weiterleiten an nginx. Falls der Cluster einen anderen Host nutzt,
   den Host im Ingress und `OIDC_REDIRECT_URIS` in `aqc-config` anpassen.
3. In Portainer zuerst den Namespace `adaptive-question-catalog` anlegen,
   falls er noch fehlt. Dort die ConfigMap `aqc-config` separat anlegen
   oder die vorhandene weiterverwenden. Die Kommentare am Anfang des
   Manifests zeigen die Schlüssel und Beispielwerte. Dort in Portainer die
   produktive FBS-Adresse und die zum FBS-Eintrag passende Provider- und
   Client-ID eintragen. `JWT_ISSUER` muss dem FBS-Aussteller entsprechen.
   Im selben Namespace das Secret
   `aqc-secrets` mit `MONGO_USER`, `MONGO_PASSWORD` und `MONGODB_URL` anlegen.
   Die URL lautet `mongodb://<user>:<URL-kodiertes-passwort>@mongo:27017/?authSource=admin`
   und muss zu den MongoDB-Zugangsdaten passen. Bei `CONFIDENTIAL` zusätzlich
   `OIDC_CLIENT_SECRET` hinterlegen. Produktionsgeheimnisse bleiben in Portainer.
4. Der Ingress setzt die vorhandene HTTPS-Konfiguration für den gemeinsamen
   Host voraus. Passenden persistenten Speicher bereitstellen.
   Bei privaten Images den Registry-Zugang konfigurieren.
5. Im produktiven FBS die Entry-URL `https://ikarus.mni.thm.de/aqc/` und
   die Redirect-URI `https://ikarus.mni.thm.de/aqc/oauth2/callback` für den
   Provider eintragen. Client-ID und Client-Typ müssen zur API-Konfiguration
   passen.
6. Das Manifest in Portainer bereitstellen oder die bestehende Anwendung
   aktualisieren. Bei der Umstellung von einem Manifest, das die ConfigMap
   selbst angelegt hat, die vorhandenen Werte sichern und im Namespace
   weiterverwenden. Die Anmeldung direkt und über die FBS-Navigation prüfen.

Vor Updates die Datenbank sichern. Geänderte Secrets ändern keine bestehenden
MongoDB-Benutzer. Nach Konfigurations- oder Imageänderungen die betroffenen
Deployments neu ausrollen.

## Lizenz

Das Projekt steht unter der **PolyForm Noncommercial License 1.0.0**.
Der vollständige Lizenztext steht in [LICENSE](LICENSE).
