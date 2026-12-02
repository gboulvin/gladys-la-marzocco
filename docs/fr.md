# La Marzocco

Pilotez vos machines à café La Marzocco depuis Gladys : marche, veille, température des chaudières et minuteur de mise en température. Les machines sont jointes via le cloud La Marzocco (celui de l'application La Marzocco Home) : elles doivent être en ligne.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis la boutique des intégrations externes.
2. Cherchez **La Marzocco** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** et saisissez l'e-mail et le mot de passe de votre compte La Marzocco Home. Le mot de passe n'est envoyé qu'au cloud La Marzocco et n'est jamais écrit dans les journaux. **Tester la connexion** vérifie le compte. L'intervalle de rafraîchissement (une minute minimum) règle la fréquence de lecture des machines.

## Utilisation

Chaque machine du compte apparaît dans l'onglet de découverte de Gladys. Ajoutez-la pour obtenir :

- **Power** : interrupteur marche / veille ;
- **Coffee boiler target** (et **Steam boiler target** sur les machines qui le permettent) : température cible en °C, dans la plage acceptée par la machine ;
- **Ready in** : minutes avant que la chaudière café soit prête (le minuteur).

### Scènes et tableaux de bord

- Déclencheurs : **Machine allumée ou en veille** et **Machine prête** (la chaudière café a atteint sa température).
- Actions : **Allumer une machine ou la mettre en veille** et **Régler la température d'une chaudière**.
- Widget **Machine à café** : état, températures des chaudières, minuteur et bouton marche / veille.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez un ticket sur le [dépôt GitHub](https://github.com/gboulvin/gladys-la-marzocco/issues).
