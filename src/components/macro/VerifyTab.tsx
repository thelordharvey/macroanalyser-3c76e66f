import { Badge, Card, Table } from "./ui";
import { CATALOG, SERIES_IDS, STALE_DAYS, fredUrl } from "@/lib/macro/catalog";
import { ageDays, fmt, frDate, last } from "@/lib/macro/series";
import { RISK_DEFS } from "@/lib/macro/risk";
import type { Model } from "./model";

const link = "underline decoration-dotted underline-offset-2 hover:text-teal-300";

export function VerifyTab({ m, errors }: { m: Model; errors: Record<string, string> }) {
  return (
    <div className="space-y-5">
      <Card title="Comment vérifier un chiffre">
        <ol className="list-inside list-decimal space-y-1 text-sm">
          <li>
            Cliquez sur le lien « FRED » à côté du chiffre : vous arrivez sur la série officielle.
          </li>
          <li>Comparez la date d'observation et la valeur.</li>
          <li>
            La liste brute est aussi disponible ici :{" "}
            <a className={link} href="/api/status" target="_blank" rel="noopener noreferrer">
              /api/status
            </a>
            .
          </li>
        </ol>
        <p className="mt-3 text-xs text-neutral-400">
          Les données sont relues au plus toutes les 15 minutes. La plupart sont quotidiennes
          (publiées avec un jour de retard ou plus), hebdomadaires ou mensuelles : ce site n'est pas
          un flux en temps réel.
        </p>
      </Card>
      <Card title="Les règles de calcul">
        <div className="space-y-3 text-sm">
          <p>
            <b>Sentiment (-100 à +100)</b> : moyenne pondérée de {RISK_DEFS.length} composants
            disponibles. Entrée en Risk-On à +30, en Risk-Off à -30 ; retour à Neutre sous 15 en
            valeur absolue. VIX au-dessus de 40 : Risk-Off forcé. Moins de 60 % de données :
            Indéterminé.
          </p>
          <p>
            <b>Pression sur la Fed</b> : inflation 40 %, emploi 30 %, activité 15 %, marché 15 %,
            moins une pénalité de stress financier (maximum 15). À partir de +25 : biais hausse ;
            -25 : biais baisse.
          </p>
          <p>
            <b>Or</b> : taux réel 30, dollar 25, Fed 20, positionnement 15, VIX 10. À partir de ±25
            : biais haussier ou baissier.
          </p>
          <p>
            <b>Décision T-S-C</b> : un scénario n'apparaît que si le thème, la structure et votre
            lecture du graphique vont dans le même sens, sans publication majeure sous 48 heures.
            Pour l'or : thème = taux réel et Fed ; structure = dollar, positionnement et VIX. Pour
            la Bourse : thème = sentiment et effet des taux ; structure = moyennes mobiles et
            crédit. Pour le dollar : thème = Fed ; structure = moyenne 50 séances et taux 2 ans.
          </p>
        </div>
      </Card>
      <Card title="Les estimations (suppositions)">
        <p className="text-sm">
          Cinq méthodes simples (dernier chiffre, moyennes sur 3, 6 et 12 publications, retour vers
          la moyenne) sont rejouées sur les 24 dernières publications au maximum. Celle qui s'est le
          moins trompée estime la suivante ; la fourchette reprend l'écart qui a couvert 8 essais
          sur 10. Aucune estimation n'entre dans les scores ni dans la décision T-S-C.
        </p>
      </Card>
      <Card title="Limites à connaître">
        <ul className="list-inside list-disc space-y-1 text-sm">
          <li>
            Ces scores sont des règles maison, transparentes mais <b>non testées sur le passé</b> :
            ils ne prédisent pas les prix.
          </li>
          <li>
            Sans source gratuite compatible, ne sont pas calculés : prix de l'or, cuivre, XLY/XLP,
            indice MOVE, PMI S&P Global, CESI, prévisions des économistes. Les ISM sont relevés à la
            main dans les communiqués, datés et hors score.
          </li>
          <li>
            Le dollar utilisé est l'indice large de la Fed, différent du DXY affiché par les
            courtiers.
          </li>
          <li>
            Octobre 2025 manque pour le CPI et le chômage : les calculs qui en dépendent sont
            signalés au lieu d'être inventés.
          </li>
          <li>Usage éducatif, pas un conseil financier.</li>
        </ul>
      </Card>
      <Card title="État de chaque source">
        <Table
          head={["Série", "Description", "Dernière date", "Valeur", "État"]}
          rows={SERIES_IDS.map((id) => {
            const p = last(m.data[id] ?? []);
            const stale = p ? ageDays(p[0], m.today) > STALE_DAYS[CATALOG[id].freq] : false;
            return [
              <a className={link} href={fredUrl(id)} target="_blank" rel="noopener noreferrer">
                {id}
              </a>,
              CATALOG[id].label,
              frDate(p?.[0]),
              fmt(p?.[1], 2),
              !p ? (
                <Badge tone="bad">Indisponible{errors[id] ? ` : ${errors[id]}` : ""}</Badge>
              ) : stale ? (
                <Badge tone="warn">Périmé</Badge>
              ) : (
                <Badge tone="good">OK</Badge>
              ),
            ];
          })}
        />
        <p className="mt-2 text-[11px] text-neutral-400">
          This product uses the FRED® API but is not endorsed or certified by the Federal Reserve
          Bank of St. Louis. Les écarts de crédit ICE BofA sont limités à trois ans d'historique sur
          FRED.
        </p>
      </Card>
    </div>
  );
}
