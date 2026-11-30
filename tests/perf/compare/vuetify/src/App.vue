<script setup>
import { ref } from 'vue';

const drawer = ref(false);
const tab = ref('overview');
const dialog = ref(false);
const toast = ref(false);
const role = ref('Viewer');
const welcome = ref(true);
const billing = ref(false);

const nav = [
  ['Overview', 'mdi-home'], ['Projects', 'mdi-folder'], ['Team', 'mdi-account-group'],
  ['Reports', 'mdi-chart-bar'], ['Billing', 'mdi-credit-card'], ['Settings', 'mdi-cog']
];
const cards = [
  ['Launch plan', 'Due 14 March', 'mdi-rocket-launch', 'Checklist, owners and dates for the spring release, from the final design review through to the announcement.'],
  ['Quarterly review', 'Due 28 March', 'mdi-chart-timeline-variant', 'Revenue, retention and support numbers for the quarter, with the commentary each team lead has added so far.'],
  ['Support rota', 'Updated yesterday', 'mdi-face-agent', 'Who is on call this month, the handover notes from last week, and the open escalations that still need an owner.']
];
const rows = [
  ['Launch plan', 'Ada Lovelace', 'On track', '$48,000'],
  ['Quarterly review', 'Grace Hopper', 'On track', '$12,500'],
  ['Support rota', 'Alan Turing', 'At risk', '$7,200'],
  ['Website refresh', 'Katherine Johnson', 'Paused', '$31,000'],
  ['Data migration', 'Edsger Dijkstra', 'Ahead', '$19,750']
];
</script>

<template>
  <v-app>
    <v-app-bar>
      <v-app-bar-nav-icon aria-label="Open navigation" @click="drawer = !drawer" />
      <v-app-bar-title>Acme Console</v-app-bar-title>
      <v-btn icon="mdi-cog" aria-label="Settings" />
    </v-app-bar>

    <v-navigation-drawer v-model="drawer" temporary>
      <v-list nav>
        <v-list-subheader>Acme Console</v-list-subheader>
        <v-list-item v-for="([label, icon], index) in nav" :key="label" :prepend-icon="icon" :title="label" :active="index === 0" link />
      </v-list>
    </v-navigation-drawer>

    <v-main id="main">
      <v-container class="py-10 d-flex flex-column ga-8">
        <div>
          <h1 class="text-h4">Projects</h1>
          <p class="text-medium-emphasis mt-2">Everything your team is working on this quarter, with owners, status and budget in one place.</p>
          <div class="d-flex flex-wrap ga-3 mt-4">
            <v-btn color="primary" variant="flat" prepend-icon="mdi-plus">New project</v-btn>
            <v-btn color="primary" variant="outlined">Import</v-btn>
            <v-btn color="primary" variant="text">Learn more</v-btn>
          </div>
        </div>

        <v-row>
          <v-col v-for="[title, subtitle, icon, body] in cards" :key="title" cols="12" md="4">
            <v-card height="100%">
              <v-card-item>
                <template #prepend><v-avatar color="surface-variant"><v-icon :icon="icon" /></v-avatar></template>
                <v-card-title>{{ title }}</v-card-title>
                <v-card-subtitle>{{ subtitle }}</v-card-subtitle>
              </v-card-item>
              <v-card-text>{{ body }}</v-card-text>
              <v-card-actions><v-btn color="primary" variant="text">Open</v-btn></v-card-actions>
            </v-card>
          </v-col>
        </v-row>

        <v-card>
          <v-card-text class="d-flex flex-column ga-4">
            <h2 class="text-h6">Invite a teammate</h2>
            <v-row>
              <v-col cols="12" md="4"><v-text-field id="invite-name" label="Full name" placeholder="Ada Lovelace" hide-details /></v-col>
              <v-col cols="12" md="4"><v-text-field id="invite-email" label="Email" type="email" placeholder="ada@example.com" hide-details /></v-col>
              <v-col cols="12" md="4"><v-select id="invite-role" v-model="role" label="Role" :items="['Viewer', 'Editor', 'Admin']" hide-details /></v-col>
            </v-row>
            <div class="d-flex flex-wrap ga-6">
              <v-checkbox v-model="welcome" label="Send a welcome email" hide-details />
              <v-switch v-model="billing" label="Allow billing access" hide-details />
            </div>
            <div><v-btn id="send-invite" color="primary" variant="flat" @click="toast = true">Send invite</v-btn></div>
          </v-card-text>
        </v-card>

        <div>
          <v-tabs v-model="tab" aria-label="Project sections">
            <v-tab value="overview">Overview</v-tab>
            <v-tab value="activity">Activity</v-tab>
            <v-tab value="settings">Settings</v-tab>
          </v-tabs>
          <v-tabs-window v-model="tab" class="pt-4">
            <v-tabs-window-item value="overview"><p>Five projects are active this quarter. Two are ahead of schedule and one is waiting on a budget decision.</p></v-tabs-window-item>
            <v-tabs-window-item value="activity"><p>Twelve updates were posted in the last seven days, most of them on the launch plan.</p></v-tabs-window-item>
            <v-tabs-window-item value="settings"><p>Project defaults, notification rules and who is allowed to archive are managed here.</p></v-tabs-window-item>
          </v-tabs-window>
        </div>

        <v-table hover>
          <thead>
            <tr><th scope="col">Project</th><th scope="col">Owner</th><th scope="col">Status</th><th scope="col" class="text-right">Budget</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row[0]">
              <td>{{ row[0] }}</td><td>{{ row[1] }}</td><td>{{ row[2] }}</td><td class="text-right">{{ row[3] }}</td>
            </tr>
          </tbody>
        </v-table>

        <div><v-btn id="open-dialog" color="primary" variant="outlined" @click="dialog = true">Archive project</v-btn></div>
      </v-container>
    </v-main>

    <v-dialog v-model="dialog" max-width="480">
      <v-card title="Archive this project?" text="Archived projects are hidden from the team and can be restored at any time from settings.">
        <template #actions>
          <v-spacer />
          <v-btn @click="dialog = false">Cancel</v-btn>
          <v-btn @click="dialog = false">Archive</v-btn>
        </template>
      </v-card>
    </v-dialog>

    <v-snackbar v-model="toast" :timeout="4000">Invitation sent</v-snackbar>
  </v-app>
</template>
