import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.personal.workbench',
  appName: '个人工作台',
  webDir: 'dist',
  backgroundColor: '#F4F6FA',
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_icon',
      iconColor: '#3A57C4',
    },
  },
}

export default config
