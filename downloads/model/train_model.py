import os, pathlib, numpy as np, tensorflow as tf, json
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, confusion_matrix, ConfusionMatrixDisplay
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
SEED=42; tf.keras.utils.set_random_seed(SEED)
ROOT=pathlib.Path("raw/ai_practice_dataset"); TR=ROOT/"train"; TE=ROOT/"test"
C=sorted(p.name for p in TR.iterdir() if p.is_dir()); N=len(C)
tp=sorted(str(p) for p in TR.rglob("*.jpg")); tl=np.array([C.index(pathlib.Path(p).parent.name) for p in tp])
fp,vp,fl,vl=train_test_split(np.array(tp),tl,test_size=0.2,random_state=SEED,stratify=tl)
IMG=(96,96)
def load(p,l):
    x=tf.io.decode_jpeg(tf.io.read_file(p),channels=3); x=tf.image.resize(tf.cast(x,tf.float32),IMG); return x,l
def ds(p,l,tr=False):
    d=tf.data.Dataset.from_tensor_slices((list(map(str,p)),np.asarray(l,np.int32)))
    if tr: d=d.shuffle(len(p),seed=SEED)
    return d.map(load,num_parallel_calls=tf.data.AUTOTUNE).batch(32).prefetch(tf.data.AUTOTUNE)
trd,vad=ds(fp,fl,True),ds(vp,vl)
aug=tf.keras.Sequential([tf.keras.layers.RandomFlip("horizontal_and_vertical",seed=SEED),tf.keras.layers.RandomRotation(0.04,seed=SEED),
  tf.keras.layers.RandomBrightness(0.12,value_range=(0,255),seed=SEED),tf.keras.layers.RandomContrast(0.12,seed=SEED)])
L=tf.keras.layers
def blk(x,f,s): 
    x=L.DepthwiseConv2D(3,strides=s,padding="same",use_bias=False)(x); x=L.BatchNormalization(momentum=0.9)(x); x=L.ReLU(6.)(x)
    x=L.Conv2D(f,1,use_bias=False)(x); x=L.BatchNormalization(momentum=0.9)(x); return L.ReLU(6.)(x)
i=tf.keras.Input((96,96,3)); x=aug(i); x=L.Rescaling(1/127.5,offset=-1)(x)
x=L.Conv2D(16,3,strides=2,padding="same",use_bias=False)(x); x=L.BatchNormalization(momentum=0.9)(x); x=L.ReLU(6.)(x)
for f,s_ in [(32,1),(64,2),(64,1),(128,2),(128,1),(128,2)]: x=blk(x,f,s_)
x=L.GlobalAveragePooling2D()(x); x=L.Dropout(0.2)(x); o=L.Dense(N,activation="softmax")(x)
m=tf.keras.Model(i,o); m.compile(optimizer=tf.keras.optimizers.Adam(1e-3),loss="sparse_categorical_crossentropy",metrics=["accuracy"])
h=m.fit(trd,validation_data=vad,epochs=30,verbose=2,callbacks=[tf.keras.callbacks.EarlyStopping("val_loss",patience=8,restore_best_weights=True),
  tf.keras.callbacks.ReduceLROnPlateau("val_loss",factor=0.5,patience=3,min_lr=1e-5)])
# test once
tep=sorted(str(p) for p in TE.rglob("*.jpg")); tel=np.array([C.index(pathlib.Path(p).parent.name) for p in tep],np.int32)
pr=m.predict(ds(tep,tel),verbose=0).argmax(1); acc=(pr==tel).mean()
rep=classification_report(tel,pr,target_names=C,digits=3); print("TEST ACC",acc); print(rep)
os.makedirs("out",exist_ok=True)
fig,ax=plt.subplots(1,2,figsize=(15,6))
e=range(1,len(h.history["accuracy"])+1); ax[0].plot(e,h.history["accuracy"],"o-",label="Training"); ax[0].plot(e,h.history["val_accuracy"],"o-",label="Validation")
ax[0].set_ylim(0,1.02); ax[0].set_xlabel("Epoch"); ax[0].set_ylabel("Accuracy"); ax[0].legend(); ax[0].grid(alpha=.3); ax[0].set_title("Training curve")
ConfusionMatrixDisplay(confusion_matrix(tel,pr),display_labels=C).plot(ax=ax[1],cmap="Blues",xticks_rotation=35,colorbar=False)
ax[1].set_title(f"Held-out test: {acc:.1%} ({(pr==tel).sum()}/{len(tel)})")
fig.suptitle("PRACTICE MODEL (trained on AI-drawn images, not real chip photos)",fontsize=13,color="#a32d2d")
plt.tight_layout(); plt.savefig("out/practice_model_results.png",dpi=130)
# int8 tflite
def rep_data():
    rng=np.random.default_rng(SEED); sel=np.concatenate([rng.choice(np.flatnonzero(fl==c),25,replace=False) for c in range(N)])
    for x,_ in ds(fp[sel],fl[sel]).unbatch().batch(1): yield [x.numpy()]
cv=tf.lite.TFLiteConverter.from_keras_model(m); cv.optimizations=[tf.lite.Optimize.DEFAULT]; cv.representative_dataset=rep_data
cv.target_spec.supported_ops=[tf.lite.OpsSet.TFLITE_BUILTINS_INT8]; cv.inference_input_type=tf.int8; cv.inference_output_type=tf.int8
b=cv.convert(); open("out/chip_stage_int8.tflite","wb").write(b); open("out/labels.txt","w").write("\n".join(C)+"\n")
it=tf.lite.Interpreter(model_content=b); it.allocate_tensors(); ii=it.get_input_details()[0]; oo=it.get_output_details()[0]
# tflite accuracy on test
ok=0
for p,l in zip(tep,tel):
    x,_=load(p,l); q=np.clip(np.round(x.numpy()/ii["quantization"][0]+ii["quantization"][1]),-128,127).astype(np.int8)[None]
    it.set_tensor(ii["index"],q); it.invoke(); ok+= int(it.get_tensor(oo["index"])[0].argmax()==l)
info=dict(test_acc_keras=float(acc),test_acc_int8=ok/len(tel),size_kb=len(b)/1024,input=ii["shape"].tolist(),in_q=list(map(float,ii["quantization"])),out_q=list(map(float,oo["quantization"])),labels=C)
json.dump(info,open("out/model_info.json","w"),indent=1); print(info)
