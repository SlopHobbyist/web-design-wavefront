/* The set-up Vuetify's project template gives: Vue, the Vuetify styles, the
   Material Design Icons font, Roboto, and components imported on demand by
   vite-plugin-vuetify. Rendered on the client. */
import { createApp } from 'vue';
import '@fontsource/roboto/300.css';
import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/700.css';
import '@mdi/font/css/materialdesignicons.css';
import 'vuetify/styles';
import { createVuetify } from 'vuetify';
import App from './App.vue';

const vuetify = createVuetify({ theme: { defaultTheme: 'dark' } });
createApp(App).use(vuetify).mount('#app');
