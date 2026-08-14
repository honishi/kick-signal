import "reflect-metadata";
import "../view/css/tailwind.css";

import { container } from "tsyringe";

import { InjectTokens } from "../di/inject-tokens";
import { configureDefaultContainer } from "../di/register";
import { SoundType } from "../domain/model/sound-type";
import { Option } from "../domain/usecase/option";

const MAX_CUSTOM_SOUND_FILE_SIZE_BYTES = 1 * 1024 * 1024; // 1MB
const CUSTOM_SOUND_STATUS_RESET_DELAY_MS = 3000;

async function renderPage() {
  await renderAutoLaunchSettingsTitle();
  await renderAutoUnmuteCheckbox();
  await renderResetSuspendOnRestartCheckbox();
  await renderNotificationSettingsTitle();
  await renderShowNotificationCheckbox();
  await renderSoundVolume();
  await renderCustomSoundSection();
}

async function renderAutoLaunchSettingsTitle() {
  const autoLaunchSettingsSpan = document.getElementById(
    "auto-launch-settings-span",
  ) as HTMLSpanElement;
  const autoLaunchSettingsText = chrome.i18n.getMessage("autoLaunchSettings");
  autoLaunchSettingsSpan.textContent = autoLaunchSettingsText;
}

async function renderAutoUnmuteCheckbox() {
  const autoUnmuteCheckbox = document.getElementById("auto-unmute-checkbox") as HTMLInputElement;
  autoUnmuteCheckbox.checked = await getAutoUnmute();
  autoUnmuteCheckbox.addEventListener("change", async () => {
    const checked = autoUnmuteCheckbox.checked;
    await setAutoUnmute(checked);
  });
  const autoUnmuteLabel = document.getElementById("auto-unmute-label") as HTMLLabelElement;
  const autoUnmuteCheckboxText = chrome.i18n.getMessage("autoUnmuteCheckbox");
  autoUnmuteLabel.innerHTML = autoUnmuteCheckboxText;
}

async function getAutoUnmute(): Promise<boolean> {
  const option = container.resolve<Option>(InjectTokens.Option);
  return await option.getAutoUnmute();
}

async function setAutoUnmute(value: boolean): Promise<void> {
  const option = container.resolve<Option>(InjectTokens.Option);
  await option.setAutoUnmute(value);
}

async function renderResetSuspendOnRestartCheckbox() {
  const resetSuspendOnRestartCheckbox = document.getElementById(
    "reset-suspend-on-restart-checkbox",
  ) as HTMLInputElement;
  resetSuspendOnRestartCheckbox.checked = await getResetSuspendOnRestart();
  resetSuspendOnRestartCheckbox.addEventListener("change", async () => {
    const checked = resetSuspendOnRestartCheckbox.checked;
    await setResetSuspendOnRestart(checked);
  });
  const resetSuspendOnRestartLabel = document.getElementById(
    "reset-suspend-on-restart-label",
  ) as HTMLLabelElement;
  const resetSuspendOnRestartCheckboxText = chrome.i18n.getMessage("resetSuspendOnRestartCheckbox");
  resetSuspendOnRestartLabel.textContent = resetSuspendOnRestartCheckboxText;
}

async function getResetSuspendOnRestart(): Promise<boolean> {
  const option = container.resolve<Option>(InjectTokens.Option);
  return await option.getResetSuspendOnRestart();
}

async function setResetSuspendOnRestart(value: boolean): Promise<void> {
  const option = container.resolve<Option>(InjectTokens.Option);
  await option.setResetSuspendOnRestart(value);
}

async function renderNotificationSettingsTitle() {
  const notificationSettingsSpan = document.getElementById(
    "notification-settings-span",
  ) as HTMLSpanElement;
  const notificationSettingsText = chrome.i18n.getMessage("notificationSettings");
  notificationSettingsSpan.textContent = notificationSettingsText;
}

async function renderShowNotificationCheckbox() {
  const showNotificationCheckbox = document.getElementById(
    "show-notification-checkbox",
  ) as HTMLInputElement;
  showNotificationCheckbox.checked = await getShowNotification();
  showNotificationCheckbox.addEventListener("change", async () => {
    const checked = showNotificationCheckbox.checked;
    await setShowNotification(checked);
  });
  const showNotificationLabel = document.getElementById(
    "show-notification-label",
  ) as HTMLLabelElement;
  const showNotificationCheckboxText = chrome.i18n.getMessage("showNotificationCheckbox");
  showNotificationLabel.textContent = showNotificationCheckboxText;
}

async function getShowNotification(): Promise<boolean> {
  const option = container.resolve<Option>(InjectTokens.Option);
  return await option.getShowNotification();
}

async function setShowNotification(value: boolean): Promise<void> {
  const option = container.resolve<Option>(InjectTokens.Option);
  await option.setShowNotification(value);
}

async function renderSoundVolume() {
  const volumeValue = await getSoundVolumeAsPercentInt();

  const volumeSlider = document.getElementById("volume-slider") as HTMLInputElement;
  volumeSlider.value = volumeValue.toString();
  volumeSlider.addEventListener("input", async () => {
    const value = parseInt(volumeSlider.value);
    await setSoundVolumeAsPercentInt(value);
    await updateVolumeValueText();
  });
  volumeSlider.addEventListener("change", playTestSound);

  const volumeLabel = document.getElementById("volume-label") as HTMLSpanElement;
  const soundVolumeText = chrome.i18n.getMessage("notificationSoundVolume");
  volumeLabel.textContent = soundVolumeText;

  await updateVolumeValueText();

  const playTestSoundButton = document.getElementById(
    "play-test-sound-button",
  ) as HTMLButtonElement;
  playTestSoundButton.addEventListener("click", playTestSound);
  const testSoundVolumeText = chrome.i18n.getMessage("testSoundVolume");
  playTestSoundButton.textContent = testSoundVolumeText;
}

async function updateVolumeValueText() {
  const volumeValue = await getSoundVolumeAsPercentInt();
  const volumeValueText = document.getElementById("volume-value-text") as HTMLSpanElement;
  volumeValueText.textContent = volumeValue.toString();
}

async function getSoundVolumeAsPercentInt(): Promise<number> {
  const option = container.resolve<Option>(InjectTokens.Option);
  const volumeValue = await option.getSoundVolume();
  return Math.round(volumeValue * 100);
}

async function setSoundVolumeAsPercentInt(value: number): Promise<void> {
  const option = container.resolve<Option>(InjectTokens.Option);
  await option.setSoundVolume(value / 100);
}

async function playTestSound() {
  const option = container.resolve<Option>(InjectTokens.Option);
  await option.playTestSound();
}

async function renderCustomSoundSection() {
  const option = container.resolve<Option>(InjectTokens.Option);

  const mainLabel = document.getElementById("custom-sound-main-label") as HTMLSpanElement;
  const subLabel = document.getElementById("custom-sound-sub-label") as HTMLSpanElement;
  const mainStatus = document.getElementById("custom-sound-main-status") as HTMLSpanElement;
  const subStatus = document.getElementById("custom-sound-sub-status") as HTMLSpanElement;
  const mainInput = document.getElementById("custom-sound-main-input") as HTMLInputElement;
  const subInput = document.getElementById("custom-sound-sub-input") as HTMLInputElement;
  const mainTestButton = document.getElementById(
    "custom-sound-main-test-button",
  ) as HTMLButtonElement;
  const subTestButton = document.getElementById(
    "custom-sound-sub-test-button",
  ) as HTMLButtonElement;
  const mainClearButton = document.getElementById(
    "custom-sound-main-clear-button",
  ) as HTMLButtonElement;
  const subClearButton = document.getElementById(
    "custom-sound-sub-clear-button",
  ) as HTMLButtonElement;
  const limitNote = document.getElementById("custom-sound-limit-note") as HTMLParagraphElement;

  mainLabel.textContent = chrome.i18n.getMessage("customSoundMainLabel");
  subLabel.textContent = chrome.i18n.getMessage("customSoundSubLabel");
  const testButtonLabel = chrome.i18n.getMessage("customSoundButtonTest");
  const clearButtonLabel = chrome.i18n.getMessage("customSoundButtonClear");
  mainTestButton.textContent = testButtonLabel;
  subTestButton.textContent = testButtonLabel;
  mainClearButton.textContent = clearButtonLabel;
  subClearButton.textContent = clearButtonLabel;
  limitNote.textContent = chrome.i18n.getMessage("customSoundLimitNote", [
    (MAX_CUSTOM_SOUND_FILE_SIZE_BYTES / (1024 * 1024)).toString(),
  ]);

  await updateCustomSoundStatus(SoundType.NEW_LIVE_MAIN, mainStatus, option);
  await updateCustomSoundStatus(SoundType.NEW_LIVE_SUB, subStatus, option);

  setupCustomSoundHandlers({
    soundType: SoundType.NEW_LIVE_MAIN,
    statusElement: mainStatus,
    inputElement: mainInput,
    testButton: mainTestButton,
    clearButton: mainClearButton,
    option,
  });

  setupCustomSoundHandlers({
    soundType: SoundType.NEW_LIVE_SUB,
    statusElement: subStatus,
    inputElement: subInput,
    testButton: subTestButton,
    clearButton: subClearButton,
    option,
  });
}

function addEventListeners() {
  document.addEventListener("DOMContentLoaded", async () => {
    await renderPage();
  });
}

configureDefaultContainer();
addEventListeners();

type CustomSoundStatusState = "unset" | "active" | "error";

interface CustomSoundHandlerConfig {
  soundType: SoundType;
  statusElement: HTMLSpanElement;
  inputElement: HTMLInputElement;
  testButton: HTMLButtonElement;
  clearButton: HTMLButtonElement;
  option: Option;
}

function setupCustomSoundHandlers(config: CustomSoundHandlerConfig): void {
  const { soundType, statusElement, inputElement, testButton, clearButton, option } = config;
  const updateStatus = async () => {
    await updateCustomSoundStatus(soundType, statusElement, option);
  };

  inputElement.addEventListener("change", async () => {
    const file = inputElement.files?.[0];
    if (!file) {
      return;
    }
    if (file.size > MAX_CUSTOM_SOUND_FILE_SIZE_BYTES) {
      const fileSizeMb = (file.size / 1024 / 1024).toFixed(2);
      const message = chrome.i18n.getMessage("customSoundStatusErrorTooLarge", [fileSizeMb]);
      setCustomSoundStatus(statusElement, message, "error");
      inputElement.value = "";
      window.setTimeout(() => {
        updateStatus().catch((error) =>
          console.error("Failed to reset custom sound status", error),
        );
      }, CUSTOM_SOUND_STATUS_RESET_DELAY_MS);
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      try {
        await option.setCustomSoundFile(soundType, file.name, dataUrl);
        await updateStatus();
      } catch (error) {
        let messageKey = "customSoundStatusErrorSave";
        if (error instanceof Error && error.message === "CUSTOM_SOUND_QUOTA_EXCEEDED") {
          messageKey = "customSoundStatusErrorQuota";
        }
        const message = chrome.i18n.getMessage(messageKey);
        setCustomSoundStatus(statusElement, message, "error");
        window.setTimeout(() => {
          updateStatus().catch((resetError) =>
            console.error("Failed to reset custom sound status", resetError),
          );
        }, CUSTOM_SOUND_STATUS_RESET_DELAY_MS);
      } finally {
        inputElement.value = "";
      }
    };
    reader.onerror = () => {
      const message = chrome.i18n.getMessage("customSoundStatusErrorSave");
      setCustomSoundStatus(statusElement, message, "error");
      inputElement.value = "";
      window.setTimeout(() => {
        updateStatus().catch((error) =>
          console.error("Failed to reset custom sound status", error),
        );
      }, CUSTOM_SOUND_STATUS_RESET_DELAY_MS);
    };
    reader.readAsDataURL(file);
  });

  testButton.addEventListener("click", async () => {
    await option.playSound(soundType);
  });

  clearButton.addEventListener("click", async () => {
    try {
      await option.clearCustomSoundFile(soundType);
      inputElement.value = "";
      await updateStatus();
    } catch (error) {
      console.error("Failed to clear custom sound file", error);
      const message = chrome.i18n.getMessage("customSoundStatusErrorSave");
      setCustomSoundStatus(statusElement, message, "error");
      window.setTimeout(() => {
        updateStatus().catch((resetError) =>
          console.error("Failed to reset custom sound status", resetError),
        );
      }, CUSTOM_SOUND_STATUS_RESET_DELAY_MS);
    }
  });
}

async function updateCustomSoundStatus(
  soundType: SoundType,
  statusElement: HTMLSpanElement,
  option: Option,
): Promise<void> {
  const data = await option.getCustomSoundFile(soundType);
  if (data) {
    setCustomSoundStatus(statusElement, data.fileName, "active");
  } else {
    setCustomSoundStatus(statusElement, chrome.i18n.getMessage("customSoundStatusUnset"), "unset");
  }
}

function setCustomSoundStatus(
  element: HTMLSpanElement,
  text: string,
  state: CustomSoundStatusState,
): void {
  element.textContent = text;
  element.classList.remove("custom-sound-status--active", "custom-sound-status--error");
  if (state === "active") {
    element.classList.add("custom-sound-status--active");
  } else if (state === "error") {
    element.classList.add("custom-sound-status--error");
  }
}
