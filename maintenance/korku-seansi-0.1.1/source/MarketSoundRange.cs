using System;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace TikMnG.Market
{
    // One track, two handles. Pointer chooses the nearest end; Enter switches
    // the keyboard handle, arrows adjust it. EndSeconds=0 retains natural end.
    public sealed class MarketSoundRange : Selectable, IDragHandler, IInitializePotentialDragHandler, ISubmitHandler
    {
        internal RectTransform track, selection, startHandle, endHandle;
        internal Action changed;
        float length, start, end;
        bool editEnd, dragging;
        public float StartSeconds { get { return start; } }
        public float EndSeconds { get { return end; } }
        public float NaturalSeconds { get { return length; } }
        public float EffectiveEnd { get { return end == 0 ? length : end; } }

        internal void Configure(float naturalSeconds, float startSeconds, float endSeconds)
        {
            length = naturalSeconds;
            start = startSeconds;
            end = endSeconds;
            editEnd = false;
            dragging = false;
            interactable = naturalSeconds > 0 && !float.IsNaN(naturalSeconds) && !float.IsInfinity(naturalSeconds);
            Refresh();
        }

        public override void OnPointerDown(PointerEventData data)
        {
            if (data.button != PointerEventData.InputButton.Left || !IsActive() || !IsInteractable()) return;
            base.OnPointerDown(data);
            float point;
            if (!PointerSeconds(data, out point)) return;
            editEnd = Mathf.Abs(point - EffectiveEnd) <= Mathf.Abs(point - start);
            dragging = true;
            MoveHandle(point);
        }

        public override void OnPointerUp(PointerEventData data) { base.OnPointerUp(data); dragging = false; }
        public void OnInitializePotentialDrag(PointerEventData data) { data.useDragThreshold = false; }
        public void OnDrag(PointerEventData data)
        {
            if (!dragging || !IsActive() || !IsInteractable()) return;
            float point;
            if (PointerSeconds(data, out point)) MoveHandle(point);
        }
        public void OnSubmit(BaseEventData data) { editEnd = !editEnd; Refresh(); }
        public override void OnMove(AxisEventData data)
        {
            if (IsInteractable() && (data.moveDir == MoveDirection.Left || data.moveDir == MoveDirection.Right))
            {
                float step = Mathf.Min(.1f, length / 100);
                MoveHandle((editEnd ? EffectiveEnd : start) + (data.moveDir == MoveDirection.Left ? -step : step));
                data.Use();
            }
            else base.OnMove(data);
        }
        protected override void OnDisable() { dragging = false; base.OnDisable(); }

        bool PointerSeconds(PointerEventData data, out float seconds)
        {
            seconds = 0;
            Vector2 point;
            if (track == null || track.rect.width <= 0 || !RectTransformUtility.ScreenPointToLocalPointInRectangle(track, data.position, data.pressEventCamera, out point)) return false;
            seconds = Mathf.Clamp01((point.x - track.rect.xMin) / track.rect.width) * length;
            return true;
        }

        void MoveHandle(float seconds)
        {
            float gap = Mathf.Min(.01f, length);
            if (editEnd)
            {
                float value = Mathf.Clamp(seconds, start + gap, length);
                end = value >= length ? 0 : value;
            }
            else start = Mathf.Clamp(seconds, 0, Mathf.Max(0, EffectiveEnd - gap));
            Refresh();
            if (changed != null) changed();
        }

        void Refresh()
        {
            if (track == null || selection == null || startHandle == null || endHandle == null) return;
            float low = length > 0 ? Mathf.Clamp01(start / length) : 0;
            float high = length > 0 ? Mathf.Clamp01(EffectiveEnd / length) : 1;
            Place(startHandle, low);
            Place(endHandle, high);
            selection.anchorMin = new Vector2(low, .5f);
            selection.anchorMax = new Vector2(high, .5f);
            selection.sizeDelta = new Vector2(0, 6);
            selection.anchoredPosition = Vector2.zero;
        }

        static void Place(RectTransform handle, float position)
        {
            handle.anchorMin = handle.anchorMax = new Vector2(position, .5f);
            handle.pivot = new Vector2(.5f, .5f);
            handle.anchoredPosition = Vector2.zero;
        }
    }
}
