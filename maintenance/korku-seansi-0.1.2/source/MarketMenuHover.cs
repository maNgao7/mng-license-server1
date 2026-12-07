using System;
using UnityEngine;
using UnityEngine.EventSystems;

namespace TikMnG.Market
{
    // One parent covers the action button, the gap and its volume slider.
    // Children do not own auditions, so crossing between them cannot restart audio.
    public sealed class MarketMenuHover : MonoBehaviour, IPointerEnterHandler, IPointerExitHandler
    {
        internal MarketMenu menu;
        internal Func<string> soundId;
        internal Func<float> volumePercent;
        internal bool hovered;

        public void OnPointerEnter(PointerEventData eventData)
        {
            if (hovered) return;
            hovered = true;
            if (menu != null) menu.BeginSoundHover(this);
        }

        public void OnPointerExit(PointerEventData eventData)
        {
            hovered = false;
            if (menu != null) menu.EndSoundHover(this);
        }

        void OnDisable()
        {
            hovered = false;
            if (menu != null) menu.EndSoundHover(this);
        }
    }
}
