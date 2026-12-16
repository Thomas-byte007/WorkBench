package com.personal.workbench;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 注册本地安全存储插件（Keystore 加密保存 API Key），需在 super.onCreate 之前完成
        registerPlugin(SecureStorePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
