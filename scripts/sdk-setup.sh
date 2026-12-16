set -e
mkdir -p /d/Android/Sdk/_dl
cd /d/Android/Sdk/_dl
if [ ! -f clt.zip ]; then
  echo "[1/4] downloading cmdline-tools..."
  curl -sL -o clt.zip https://dl.google.com/android/repository/commandlinetools-win-11076708_latest.zip
fi
ls -la clt.zip
/c/windows/System32/tar.exe -xf clt.zip
mkdir -p /d/Android/Sdk/cmdline-tools
rm -rf /d/Android/Sdk/cmdline-tools/latest
mv cmdline-tools /d/Android/Sdk/cmdline-tools/latest
export JAVA_HOME="D:\\develop\\Java\\jdk-17"
SDKM="/d/Android/Sdk/cmdline-tools/latest/bin/sdkmanager.bat"
echo "[2/4] accepting licenses..."
yes | "$SDKM" --licenses --sdk_root="D:\\Android\\Sdk" > lic.log 2>&1 || true
echo "[3/4] installing platform-tools / android-35 / build-tools 35.0.0 (about 250MB, be patient)..."
yes | "$SDKM" "platform-tools" "platforms;android-35" "build-tools;35.0.0" --sdk_root="D:\\Android\\Sdk" > install.log 2>&1
echo "[4/4] SDK DONE"
ls /d/Android/Sdk
