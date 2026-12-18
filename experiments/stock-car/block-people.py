"""APEX Bridge, two performances. 24 fps. Local forward -Y.
Geometry cache Cast.blend uses the head animation mesh and hand of Blender
Human Base Meshes v1.4.1 (CC0), Multires level 1, without linked materials.
Rebuild with blender -b --factory-startup -P experiments/stock-car/block-people.py -- cache
Source zip from https://mirror.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip
"""
from pathlib import Path
import sys
from math import pi, sin, cos, sqrt, exp, radians, atan2
import bpy
from mathutils import Matrix as M, Vector as V, Euler
from functools import lru_cache

work=Path(__file__).resolve().parents[2]/'output/stock-car/Block/People'
cache=work/'Cast.blend'

def prepare():
    from zipfile import ZipFile
    from hashlib import sha256
    path=Path.home()/'Downloads/human-base-meshes-bundle-v1.4.1.zip'
    assert sha256(path.read_bytes()).hexdigest()=='811f43accbb31a88266d932f8f5563b2d13586fca0ba2693aad1f5fe582b3515'
    work.mkdir(exist_ok=True,parents=True)
    src=work/'Base.blend'
    with ZipFile(path) as z:
        src.write_bytes(z.read(next(x for x in z.namelist() if x.endswith('.blend'))))
    with bpy.data.libraries.load(str(src)) as (_,dest):
        dest.objects=['GEO-head_animation_realistic','Hand  - Realistic']
    output=set()
    for o in dest.objects:
        bpy.context.scene.collection.objects.link(o)
        o.modifiers[0].levels=1
        bpy.context.view_layer.update()
        me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        me.name='Press-'+('hand' if 'Hand' in o.name else 'head')
        me.materials.clear()
        output.add(me)
        bpy.data.objects.remove(o,do_unlink=True)
    bpy.data.libraries.write(str(cache),output,fake_user=True,compress=True)
    src.unlink()

def mesh(name,verts,faces):
    me=bpy.data.meshes.new(name)
    me.from_pydata(verts,[],faces)
    me.update()
    return me

def obj(parent,name,data=None,loc=(0,0,0),mat=None,smooth=True):
    o=bpy.data.objects.new(name,data)
    bpy.context.scene.collection.objects.link(o)
    o.parent=parent
    o.location=loc
    if mat:
        data.materials.append(mat)
        if smooth and o.type=='MESH':
            data.polygons.foreach_set('use_smooth',[True]*len(data.polygons))
    return o

@lru_cache(None)
def paint(name,col,rough=.45,metal=0,weave=0):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*col,1)
    m.use_nodes=True
    nt=m.node_tree
    b=nt.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value=(*col,1)
    b.inputs['Metallic'].default_value=metal
    b.inputs['Roughness'].default_value=rough
    if weave:
        n=nt.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value=weave
        n.inputs['Detail'].default_value=2.5
        bump=nt.nodes.new('ShaderNodeBump')
        bump.inputs['Distance'].default_value=.0012
        bump.inputs['Strength'].default_value=.44
        nt.links.new(n.outputs[0],bump.inputs['Height'])
        nt.links.new(bump.outputs[0],b.inputs['Normal'])
        if weave>110:
            b.inputs['Sheen Weight'].default_value=.098
        color=nt.nodes.new('ShaderNodeValToRGB')
        gain=.38 if weave>100 else .145
        color.color_ramp.elements[0].position=.26
        color.color_ramp.elements[1].position=.74
        for el,g in zip(color.color_ramp.elements,(1-gain,1+gain)):
            el.color=(*(x*g for x in col),1)
        nt.links.new(n.outputs[0],color.inputs[0])
        nt.links.new(color.outputs[0],b.inputs['Base Color'])
    return m

def rings(parent,name,rows,mat,n=32,wrinkle=0,offset=(0,0,0)):
    vs=[]; fs=[]
    for j,row in enumerate(rows):
        z,rx,ry,*xy=row
        cx,cy=xy or (0,0)
        for i in range(n):
            a=i*2*pi/n
            k=1+wrinkle*(sin(8*a+z*2)+.6*sin(5*a-2*j)+.25*cos(17*a-j))
            vs.append((cx+rx*k*cos(a),cy+ry*k*sin(a),z+wrinkle*.12*cos(3*a+j*.8)))
            if j:
                q=(j-1)*n
                p=q+(i+1)%n
                fs.append((q+i,p,p+n,q+i+n))
    fs.extend([tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))])
    return obj(parent,name,mesh(name,vs,fs),offset,mat)

def ell(parent,pos,size,mat):
    return rings(parent,'Contour',[(size[2]*sin(t),size[0]*cos(t),size[1]*cos(t)) for t in [(i/14-.5)*3.13 for i in range(15)]],mat,24,offset=pos)

def box(parent,pos,size,mat,bevel=.002):
    x,y,z=[s*.5 for s in size]
    o=rings(parent,'Housing',[(-z,x*sqrt(2),y*sqrt(2)),(z,x*sqrt(2),y*sqrt(2))],mat,4,offset=pos)
    for k,v in enumerate(o.data.vertices):
        v.co.xy=[(-x,-y),(x,-y),(x,y),(-x,y)][k%4]
    for p in o.data.polygons:p.use_smooth=False
    if bevel:
        b=o.modifiers.new('Rolled edges','BEVEL');b.width=bevel;b.segments=3
    return o

def cable(parent,points,rad,mat):
    c=bpy.data.curves.new('Binding','CURVE')
    c.dimensions='3D';c.bevel_depth=rad;c.bevel_resolution=2;c.resolution_u=4
    sp=c.splines.new('BEZIER');sp.bezier_points.add(len(points)-1)
    for p,co in zip(sp.bezier_points,points):
        p.co=co;p.handle_left_type=p.handle_right_type='AUTO'
    return obj(parent,'Piping',c,mat=mat)

def roundel(parent,pos,r,h,mat,axis=0):
    o=rings(parent,'Machined',[(z,a,a) for z,a in [(-h*.5,r*.97),(-h*.44,r),(h*.44,r),(h*.5,r*.97)]],mat,48,offset=pos)
    o.rotation_euler.x=axis
    return o

def textile():
    global skin,coal,amber,steel,ink,cloth,red,cream,olive,hair
    skin=paint('Winter sun',(.345,.145,.082),.48,0,94)
    coal=paint('Cordura',(.011,.014,.019),.65,.01,140)
    amber=paint('Vermilion shell',(.74,.082,.014),.43,0,155)
    steel=paint('Polished',(.35,.34,.31),.21,.91)
    ink=paint('Black alloy',(.012,.013,.016),.32,.63)
    cloth=paint('Ink twill',(.019,.037,.051),.67,0,186)
    red=paint('Tape',(.68,.026,.004))
    cream=paint('Seam tape',(.8,.79,.69),.3,.15)
    olive=paint('Waxed canvas',(.072,.084,.055),.53,.01,162)
    hair=paint('Eyebrows',(.019,.01,.006),.66,0,78)

def stock(name):
    if not cache.exists(): prepare()
    title='Press-'+name
    if title not in bpy.data.meshes:
        with bpy.data.libraries.load(str(cache)) as (_,dest):
            dest.meshes=[title]
    d=bpy.data.meshes[title].copy()
    d.materials.clear()
    return d

def portrait(parent,officer):
    # Eye-centred pivot. Upper face is covered by the camera or visor.
    head=obj(parent,'Line of sight')
    d=stock('head')
    for v in d.vertices:
        v.co=v.co*.9+V((0,.104,-.279))
        x,y,z=v.co
        if z<-.088:
            # Tuck the neck stump into the close-fitting storm collar.
            k=smooth(-z,.088,.16)
            v.co.x*=(1-.77*k)
            v.co.y=(1-.83*k)*y+.83*k*.113
            v.co.z=max(-.153,z)
        if z>.026:
            k=smooth(z,.026,.096)
            v.co.x*=1-.38*k
            v.co.y=y*(1-.38*k)+.38*k*.067
            v.co.z-=k*.028
    o=obj(head,'Portrait',d,mat=skin)
    lip=paint('Lips',(.272,.075,.047),.47)
    d.materials.append(lip);d.materials.append(hair)
    for p in d.polygons:
        x,y,z=p.center
        if y<-.012 and (x/.026)**2+((z+.066)/.009)**2<1: p.material_index=1
        if y>.086 and z>-.006 and z<.035: p.material_index=2
    eye=paint('Sclera',(.48,.405,.32),.21)
    for s in (-1,1):
        x=s*.0285
        ell(head,(x,.0013,0),(.0195,.0144,.0146),eye)
        ell(head,(s*.019,.0009,0),(.012,.012,.012),eye)
        ell(head,(x,-.0124,-.0021),(.0058,.0019,.0058),hair)
        ell(head,(x,-.014,-.0021),(.0029,.00072,.0029),ink)
        glint=paint('Catchlight',(.96,.874,.674),.05)
        glint.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value=(1,.83,.71,1)
        glint.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=1.87
        ell(head,(x-.0016,-.01481,-.0004),(.00087,.00027,.00067),glint)
        for j in range(8):
            a=j*.00044
            cable(head,[(s*(.013+a),-.021,.012+a),(s*.032,-.018,.016+a),(s*.041,-.016,.016+a*.74),(s*(.056-a),-.007,.012+a*.16)],.00055,hair)
        ell(head,(s*.074,.048,.008),(.005,.019,.021),hair)
    # Ribbed beanie or weather cap.
    hat=coal if not officer else cloth
    rings(head,'Wool',[(-.01,.067,.086,0,.074),(.035,.089,.104,0,.073),(.072,.086,.098,0,.073),(.104,.065,.081,0,.067),(.127,.031,.04,0,.052),(.13,.01,.02,0,.05)],hat,48,.011).rotation_euler.x=-.30
    rings(head,'Band',[(.024,.089,.104,0,.073),(.029,.094,.109,0,.073),(.062,.092,.107,0,.073),(.065,.086,.102,0,.073)],hat,48,.004).rotation_euler.x=-.30
    if officer:
        ell(head,(0,-.023,.027),(.087,.062,.007),cloth)
        for s in (-1,1):
            box(head,(s*.034,-.023,.001),(.065,.012,.038),ink,.007).rotation_euler.z=.16*s
    else:
        box(head,(.043,-.015,.047),(.023,.008,.022),amber).rotation_euler.z=.55
        for k in range(42):
            a=pi+k*pi/41
            def p(z,x,y): return (x*cos(a),(.073+y*sin(a))*.955+z*.296,z*.955-(.073+y*sin(a))*.296)
            cable(head,[p(.03,.094,.109),p(.047,.094,.109),p(.06,.093,.108)],.0007,hat)
    return head

def hand(parent,left,flex):
    d=stock('hand')
    for v in d.vertices:
        x,y,z=v.co
        z=min(z,.026)
        thumb=x>.046 and z>-.123 and (y>.013 or x>.063 or z>-.080)
        if thumb:
            blend=smooth(x,.046,.078)
            x-=flex*.041*blend
            y+=flex*.021*blend
            z+=.10*flex*blend*max(0,(-z-.04)/.076)
        else:
            bend=max(0,-z-.084)
            if bend and flex:
                # MCP and two knuckles wrap round the grip.
                r=.043/flex; a=bend/r
                z=-.084-(r-y)*sin(a)
                y=r-(r-y)*cos(a)
                x*=1-.25*flex*min(1,bend/.08)
                if not left and flex>.8:
                    # Index lands on shutter rather than the focusing ring.
                    q=smooth(x,.017,.025)
                    z+=q*.027*smooth(bend,.002,.056)
                    y+=q*(.009*smooth(bend,0,.02)-.041*smooth(bend,.018,.10))
                    x+=q*.019*smooth(bend,0,.04)
        v.co=V((-x if left else x,y,z))*.94
    if left:d.flip_normals()
    if not left and flex>.8:
        import bmesh
        bm=bmesh.new();bm.from_mesh(d)
        for _ in range(3): bmesh.ops.smooth_vert(bm,verts=[v for v in bm.verts if v.co.x>.02],factor=.54,use_axis_x=True,use_axis_y=True,use_axis_z=True)
        bm.to_mesh(d);bm.free()
    h=obj(parent,'Palm',d,mat=skin)
    if not left and flex>.8:
        h.shape_key_add(name='Rest')
        press=h.shape_key_add(name='Release')
        for p in press.data:
            x,y,z=p.co
            p.co.x-=.0039*smooth(x,.023,.04)*smooth(-z,.061,.085)
        for f,val in [(409,0),(414,1),(419,0)]:
            press.value=val
            press.keyframe_insert('value',frame=f)
    return h

def camera(parent):
    rig=obj(parent,'Press camera optical centre')
    box(rig,(0,.015,0),(.153,.061,.098),coal,.009)
    box(rig,(0,.013,.044),(.148,.056,.021),ink,.005)
    box(rig,(0,.009,.054),(.052,.058,.03),ink,.007)
    box(rig,(0,.046,.046),(.043,.02,.029),coal,.004)
    box(rig,(-.062,-.012,0),(.039,.051,.098),coal,.011)
    box(rig,(.01,.046,-.006),(.086,.006,.061),ink)
    for s in (-1,1):
        roundel(rig,(s*.054,.012,.06),.015,.013,ink)
        roundel(rig,(s*.054,.012,.067),.013,.002,steel)
        box(rig,(s*.078,.015,.027),(.011,.014,.013),steel)
    roundel(rig,(-.064,-.025,.05),.009,.011,steel)
    for a,b,r,m in [(.015,.026,.047,steel),(.026,.046,.048,ink),(.046,.048,.0485,red),(.048,.154,.048,ink),(.054,.092,.049,coal),(.107,.126,.049,coal),(.128,.132,.0495,steel),(.148,.151,.05,ink)]:
        roundel(rig,(0,-.5*(a+b),0),r,b-a,m,pi/2)
    for k in range(12):roundel(rig,(0,-.055-k*.0032,0),.04935,.0014,ink,pi/2)
    for k in range(72):
        a=2*pi*k/72
        t=box(rig,(.0491*cos(a),-.116,.0491*sin(a)),(.0018,.018,.0026),coal,.0004)
        t.rotation_euler.y=-a
    for k in range(13):
        a=.34+k*.067
        m=box(rig,(-.048*sin(a),-.099,.048*cos(a)),(.0007,.006 if k%4==0 else .002,.002),cream if k else red,0)
        m.rotation_euler.y=-a
    for s in (-1,1):
        cable(rig,[(s*.08,.01,.026),(s*.085,.022,-.016),(s*.066,.028,-.104),(s*.038,.022,-.144),(0,.024,-.15)],.0034,coal)
    optics=paint('Multicoat',(.009,.029,.046),.105,.74)
    ell(rig,(0,-.153,0),(.042,.008,.042),optics)
    roundel(rig,(.06,-.018,.03),.005,.004,red,pi/2)
    for y in (.157,.16):
        rim=rings(rig,'Retaining ring',[(y,.044,.044),(y+.001,.045,.045),(y+.001,.046,.046),(y,.047,.047)],ink,64)
        rim.rotation_euler.x=pi/2
        # Leave the glass visible through the bore.
        import bmesh
        bm=bmesh.new();bm.from_mesh(rim.data)
        bmesh.ops.delete(bm,geom=[f for f in bm.faces if len(f.verts)>10],context='FACES')
        bm.to_mesh(rim.data);bm.free()
    return rig

def apparel(parent,officer):
    root=obj(parent,'Shift over feet',(None),loc=(0,0,.94))
    fabric=cloth if officer else olive
    for s in (-1,1):
        # Front foot turned out, knees slightly bent.
        leg=rings(parent,'Drill',[(.085,.062,.063),(.146,.077,.082),(.18,.07,.07),(.22,.074,.083),(.35,.078,.082),(.43,.069,.08),(.45,.077,.079),(.47,.078,.09),(.52,.08,.078),(.61,.091,.095),(.8,.104,.112),(.98,.088,.108)],cloth,24,.043)
        for v in leg.data.vertices:
            t=max(0,min(1,v.co.z-.04))
            v.co.x+=s*(.175-.082*t)
            v.co.y+=s*.079*(1-t)-.038*sin(pi*t)
        foot=obj(parent,'Heel',loc=(s*.17,s*.075,0))
        foot.rotation_euler.z=s*.13
        box(foot,(0,-.038,.024),(.134,.275,.038),coal,.012)
        ell(foot,(0,-.061,.067),(.068,.133,.056),ink)
        ell(foot,(0,.007,.105),(.066,.084,.085),coal)
    rings(root,'Jacket',[(-.108,.192,.133),(-.097,.199,.143),(-.072,.198,.142),(-.035,.19,.128),(.004,.18,.126),(.084,.192,.126),(.18,.188,.121),(.279,.207,.132),(.355,.219,.146),(.423,.228,.138),(.474,.212,.111),(.501,.189,.09),(.525,.102,.079),(.53,.08,.07)],fabric,40,.023)
    if officer:
        for z in (.062,.141,.385):
            rings(root,'Reflector',[(v,.215 if z>.3 else .203,.155 if z>.3 else .138) for v in (z,z+.038)],cream,36,.003)
        for s in (-1,1):
            cable(root,[(s*.117,-.109,.133),(s*.117,-.13,.398),(s*.12,-.081,.487),(s*.113,.001,.525),(s*.112,.106,.386),(s*.122,.105,.16)],.029,amber)
    else:
        for s in (-1,1):
            box(root,(s*.105,-.115,.294),(.115,.028,.126),olive,.012)
            box(root,(s*.105,-.133,.342),(.117,.01,.042),olive,.007)
            roundel(root,(s*.105,-.14,.337),.006,.004,ink,pi/2)
    cable(root,[(0,-.14,-.09),(0,-.128,.098),(0,-.147,.36),(0,-.097,.503),(0,-.089,.54)],.006,coal)
    box(root,(0,-.13,.441),(.011,.015,.043),steel)
    rings(root,'Neck',[(.45,.075,.067),(.6,.053,.057),(.615,.046,.049)],skin,32)
    rings(root,'Storm collar',[(.456,.145,.116),(.5,.118,.107),(.556,.114,.109),(.582,.108,.102)],coal,40,.016)
    rings(root,'Rim',[(.565,.112,.105),(.576,.114,.108)],fabric,40,.012)
    if not officer:
        rings(root,'Wool scarf',[(.541,.11,.093,0,-.027),(.567,.12,.123,0,-.02),(.576,.122,.121,0,-.024),(.589,.124,.119,0,-.026),(.603,.113,.117,0,-.027),(.604,.117,.111,0,-.031),(.606,.096,.103,0,-.033)],cloth,42,.02)
    return root

def arm(parent,officer,left):
    a=obj(parent,'Sleeve')
    b=obj(parent,'Cuff')
    fabric=amber if officer else olive
    upper=[(-.16,.042),(-.12,.074),(0,.091),(.067,.091),(.11,.083),(.21,.082),(.29,.084),(.44,.079),(.59,.077),(.72,.073),(.82,.077),(.86,.074),(.9,.078),(1.01,.075),(1.10,.06),(1.14,.045)]
    lower=[(-.145,.042),(-.12,.063),(-.09,.071),(.019,.08),(.066,.077),(.12,.076),(.21,.081),(.27,.077),(.43,.074),(.49,.077),(.55,.07),(.65,.072),(.695,.06),(.74,.063),(.79,.055),(.82,.059),(.847,.05),(.9,.041)]
    for part,profile in [(a,upper),(b,lower)]:
        sleeve=rings(part,'Gathered sleeve',[(z,r,.95*r) for z,r in profile],fabric,24,.053)
        sub=sleeve.modifiers.new('Round gathered seams','SUBSURF')
        sub.levels=sub.render_levels=1
    rings(b,'Ribbed cuff',[(.8,.047,.047),(.828,.051,.051),(.96,.042,.042),(.97,.039,.039)],coal,32,.019)
    rings(b,'Hem',[(.86,.052,.052),(.888,.05,.05)],cream if officer else olive,32,.012)
    if officer:rings(a,'Reflector',[(.46,.083,.083),(.607,.082,.082)],cream,32,.011)
    else:
        cable(a,[(.001,.089,.03),(.001,.078,.45),(.001,.071,.81)],.0014,cloth)
        box(b,(0,.05,.855),(.045,.008,.052),olive)
    h=hand(parent,left,.18 if officer else (.31 if left else .91))
    for o in [a,b,h]:o.rotation_mode='QUATERNION'
    return a,b,h

def smooth(t,a,b):
    u=max(0,min(1,(t-a)/(b-a)))
    return u*u*(3-2*u)

def key(o,f,*properties):
    for p in properties:o.keyframe_insert(p,frame=f)

def transform(xaxis,yaxis,zaxis):
    return M((xaxis,yaxis,zaxis)).transposed().to_quaternion()

def gesture(armset,shoulder,wrist,rotation,side,time,free=0):
    a,b,h=armset
    h.location=wrist
    rr=rotation.copy()
    rr.make_compatible(h.rotation_quaternion)
    h.rotation_quaternion=rr
    key(h,time,'location','rotation_quaternion')
    d=wrist-shoulder
    n=d.normalized()
    # Reach the contact point first. Elbow pole follows the outside of the ribcage.
    pole=V((side*(.72 if free else .42),.56,-1))
    elbow=shoulder+d*.525+(pole-n*n.dot(pole)).normalized()*sqrt(max(.001,.316**2-.25*d.length**2))
    for part,start,end in [(a,shoulder,elbow),(b,elbow,wrist)]:
        v=end-start
        part.location=start
        rot=v.to_track_quat('Z','Y')
        rot.make_compatible(part.rotation_quaternion)
        part.rotation_quaternion=rot
        part.scale.z=v.length
        key(part,time,'location','rotation_quaternion','scale')

def performer(officer):
    textile()
    parent=obj(None,'Bridge marshal' if officer else 'Press | No. 17')
    torso=apparel(parent,officer)
    head=portrait(parent,officer)
    arms=[arm(parent,officer,s>0) for s in (-1,1)]
    if not officer: rig=camera(parent)
    for f in sorted(set(range(-3,580,3))|{288,326,384,410,412,413,414,415,417,421,470,575}):
        t=f/24
        breath=sin(t*2.44)
        if officer:
            cue=smooth(t,8.73,9.54)-smooth(t,18.72,19.44)
            go=smooth(t,18.63,19.30)-smooth(t,19.32,20.62)
            turn=smooth(t,6.57,7.63)-smooth(t,14.54,15.33)+smooth(t,18.2,18.81)-smooth(t,20.5,21.9)
            roll=-.037*cue+.053*go
            yaw=.31*(1-turn)-.24*go
            lean=.044+.04*cue-.048*go
            down=.02*cue
        else:
            reach=smooth(t,11.22,11.99)-smooth(t,13.60,14.47)
            lift=smooth(t,12,13.60)
            press=smooth(t,14.34,15.94)-smooth(t,19.61,21.14)
            click=smooth(t,17.15,17.25)-smooth(t,17.25,17.41)
            iris=smooth(t,10,11.9)-smooth(t,12.3,13.46)
            yaw=-.12*reach+.015*(1-press)*sin(.7*t)
            roll=.036*reach-.04*press
            lean=.033+.17*reach*(1-lift)+.224*press
            down=.078*iris+.038*press
        torso.location=(.009*sin(t*.81),-.022*lean,.94+.002*breath-down)
        torso.rotation_euler=(lean,roll,yaw)
        mat=torso.rotation_euler.to_matrix()
        head.location=torso.location+mat@V((0,-.113,.688+.001*breath))
        if officer:
            head.rotation_euler=(.16+.1*turn+.032*sin(2*t),-.03*turn,.61*(1-turn)-.35*go+.03*sin(t))
        else:
            head.location=V(head.location).lerp(V((0,-.320,1.549+.0006*breath)),press)
            head.rotation_euler=(.19+.32*press+.23*iris+.013*sin(2*t)*(1-press),.04*(1-press),yaw-.29*iris+.22*(1-press)*sin(t*.77))
            pos=V((-.103,-.299,1.197+.005*breath-.025*reach))
            pos.x-=.047*reach
            pos=pos.lerp(V((-.032,-.355,1.48+.0007*breath-.0007*click)),press)
            angle=Euler((.29+.269*press+.0014*click,.026*(1-press),.103*(1-press)))
            rig.location=pos;rig.rotation_euler=angle
            key(rig,f,'location','rotation_euler')
        key(torso,f,'location','rotation_euler')
        key(head,f,'location','rotation_euler')
        for i,side in enumerate((-1,1)):
            sh=torso.location+mat@V((side*.204,.003,.43))
            if officer:
                # Right palm to driver, then sweep the arm downstream to release.
                wr=V((side*.264,-.078+.027*sin(t*1.6),.83+.02*sin(t*1.11)))
                rot=Euler((-.08,0,side*1.32)).to_quaternion()
                if side<0:
                    wr=wr.lerp(V((-.342,-.445,1.576+.011*sin(t*2.1))),cue)
                    wr=wr.lerp(V((-.66,-.283,1.264+.18*cue)),go)
                    rot=rot.slerp(Euler((pi-.087,.1,.06)).to_quaternion(),cue)
                    rot=rot.slerp(Euler((-.5,1.15,-.29)).to_quaternion(),go)
            elif side<0:
                wr=pos+angle.to_matrix()@V((-.092,.056,.002-.001*click))
                rot=angle.to_quaternion()@transform((0,0,1),(1,0,0),(0,1,0))
            else:
                hold=smooth(t,10.97,11.94)-smooth(t,13.61,14.33)
                wr=pos+angle.to_matrix()@V((.024,.035,-.076))
                wr=wr.lerp(V((.229,-.296,1.003+.77*lift)),hold)
                # Slide fingers under the rail, withdraw before supporting lens.
                wr.y+=.083*sin(pi*hold)
                rot=angle.to_quaternion().slerp(Euler((-.02,0,0)).to_quaternion(),hold)@transform((-1,0,0),(0,0,1),(0,1,0))
            gesture(arms[i],sh,wr,rot,side,f,officer)
    return parent

def photographer():
    return performer(False)

def guard():
    return performer(True)

def test():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=3
    scene.cycles.use_denoising=True
    scene.render.resolution_x=720
    scene.render.resolution_y=640
    scene.render.resolution_percentage=100
    scene.world=bpy.data.worlds.new('Studio')
    scene.world.color=(.42,.46,.51)
    for at,col,watts in [((-2,-1,3),(1,.68,.4),130),((1,1,2),(.79,.91,1),210)]:
        l=bpy.data.lights.new('Softbox','AREA');l.energy=watts;l.color=col;l.size=1.5
        light=obj(None,'Lamp',l,at)
        light.rotation_euler=(V((0,0,1.37))-V(at)).to_track_quat('-Z','Y').to_euler()
    cam=obj(None,'Camera',bpy.data.cameras.new('Camera'))
    scene.camera=cam
    cam.data.lens=62
    a=photographer();b=guard();b.location.x=3
    for frame,loc,look in [(414,(-.871,-1.24,1.57),(0,-.22,1.443)),(309,(1.4,-1.43,1.8),(0,-.18,1.4)),(288,(-1.2,-1.29,1.44),(0,-.12,1.36)),(222,(2.74,-3.53,1.3),(2.976,0,1.03))]:
        cam.location=loc
        cam.rotation_euler=(V(look)-V(loc)).to_track_quat('-Z','Y').to_euler()
        scene.frame_set(frame)
        scene.render.filepath=str(work/f'{frame}.png')
        bpy.ops.render.render(write_still=True)

if __name__=='__main__' and '--' in sys.argv:
    if sys.argv[-1]=='cache':prepare()
    if sys.argv[-1]=='test':test()
