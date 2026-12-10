// Starts the Vue application and installs Pinia, routing, and the global stylesheet.
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { makeRouter } from './router'
import './style.css'

createApp(App).use(createPinia()).use(makeRouter()).mount('#app')
